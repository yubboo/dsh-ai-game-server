import { Context, Service } from "cordis";
import { z } from "zod";
import {
  ToolDescriptorSchema,
  toMcpToolName,
  type ToolDescriptor,
} from "@dsh-ai-game-server/contracts-core";
import type { RegisteredTool, ToolExecutionContext, ToolLogInput } from "./types.js";

interface StoredTool {
  descriptor: ToolDescriptor;
  inputSchema: z.ZodType;
  lockKey?: (input: unknown) => string | undefined;
  handler: (input: unknown, execCtx: ToolExecutionContext) => Promise<unknown>;
}

export interface ExecutionSink {
  emitEvent: (kind: string, message: string, taskId?: string) => void;
  emitLog: (entry: ToolLogInput) => void;
}

function toCleanJsonSchema(schema: z.ZodType): Record<string, unknown> {
  const json = z.toJSONSchema(schema, { target: "draft-2020-12" }) as Record<string, unknown>;
  const cleaned: Record<string, unknown> = { ...json };
  delete cleaned.$schema;
  return cleaned;
}

export class ToolRegistryService extends Service {
  static readonly name = "toolRegistry";

  private readonly tools = new Map<string, StoredTool>();
  private readonly activeLocks = new Map<string, string>();
  private readonly activeTasks = new Map<string, AbortController>();
  private readonly changeListeners = new Set<() => void>();

  constructor(ctx: Context) {
    super(ctx, "toolRegistry", true);
  }

  protected override stop(): void {
    for (const controller of this.activeTasks.values()) {
      controller.abort(new Error("Daemon 正在关闭"));
    }
    this.activeTasks.clear();
    this.activeLocks.clear();
    this.tools.clear();
    this.changeListeners.clear();
  }

  register<TSchema extends z.ZodType>(
    tool: RegisteredTool<TSchema>,
    ownerCtx?: Context,
  ): () => void {
    if (this.tools.has(tool.name)) {
      throw new Error(`工具 ${tool.name} 已注册，不能重复注册`);
    }

    const descriptor = ToolDescriptorSchema.parse({
      name: tool.name,
      mcpName: toMcpToolName(tool.name),
      title: tool.title,
      description: tool.description,
      category: tool.category,
      riskLevel: tool.riskLevel,
      requiresApproval: tool.requiresApproval,
      timeoutMs: tool.timeoutMs,
      cancellable: tool.cancellable,
      auditEvent: tool.auditEvent,
      inputJsonSchema: toCleanJsonSchema(tool.inputSchema),
    });

    const stored: StoredTool = {
      descriptor,
      inputSchema: tool.inputSchema,
      handler: (input, execCtx) => tool.handler(input as z.infer<TSchema>, execCtx),
      ...(tool.lockKey ? { lockKey: (input) => tool.lockKey!(input as z.infer<TSchema>) } : {}),
    };

    this.tools.set(tool.name, stored);
    this.notifyChanged();

    const unregister = () => {
      if (this.tools.delete(tool.name)) {
        this.notifyChanged();
      }
    };

    if (ownerCtx) {
      ownerCtx.effect(() => unregister);
    }
    return unregister;
  }

  listDescriptors(): ToolDescriptor[] {
    return [...this.tools.values()].map((item) => item.descriptor);
  }

  getDescriptor(toolName: string): ToolDescriptor | undefined {
    return this.tools.get(toolName)?.descriptor;
  }

  onChange(listener: () => void): () => void {
    this.changeListeners.add(listener);
    return () => {
      this.changeListeners.delete(listener);
    };
  }

  cancel(taskId: string, reason = "任务已被取消"): boolean {
    const controller = this.activeTasks.get(taskId);
    if (!controller) return false;
    controller.abort(new Error(reason));
    return true;
  }

  async execute(
    taskId: string,
    toolName: string,
    rawInput: unknown,
    timeoutMs: number,
    sink: ExecutionSink,
  ): Promise<unknown> {
    const stored = this.tools.get(toolName);
    if (!stored) {
      throw new Error(`当前节点未注册工具：${toolName}`);
    }

    const parsedInput = stored.inputSchema.parse(rawInput);
    const lockKey = stored.lockKey?.(parsedInput);
    if (lockKey) {
      const holder = this.activeLocks.get(lockKey);
      if (holder) {
        throw new Error(`资源 ${lockKey} 正被任务 ${holder} 占用，请稍后重试`);
      }
      this.activeLocks.set(lockKey, taskId);
    }

    const controller = new AbortController();
    this.activeTasks.set(taskId, controller);
    const effectiveTimeout = Math.min(timeoutMs, stored.descriptor.timeoutMs);
    const timer = setTimeout(() => {
      controller.abort(new Error(`工具 ${toolName} 执行超时（${Math.round(effectiveTimeout / 1000)} 秒）`));
    }, effectiveTimeout);

    const execCtx: ToolExecutionContext = {
      taskId,
      signal: controller.signal,
      emitEvent: (kind, message) => sink.emitEvent(kind, message, taskId),
      emitLog: (entry) => sink.emitLog(entry),
    };

    try {
      return await stored.handler(parsedInput, execCtx);
    } finally {
      clearTimeout(timer);
      this.activeTasks.delete(taskId);
      if (lockKey && this.activeLocks.get(lockKey) === taskId) {
        this.activeLocks.delete(lockKey);
      }
    }
  }

  private notifyChanged(): void {
    for (const listener of this.changeListeners) {
      listener();
    }
  }
}

declare module "cordis" {
  interface Context {
    toolRegistry: ToolRegistryService;
  }
}
