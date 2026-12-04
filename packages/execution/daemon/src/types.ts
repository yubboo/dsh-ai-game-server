import type { z } from "zod";
import type { ToolRiskLevel } from "@dsh-ai-game-server/contracts-core";

export interface ToolLogInput {
  source: string;
  instanceId?: string;
  level?: "info" | "warn" | "error";
  line: string;
}

export interface ToolExecutionContext {
  taskId: string;
  signal: AbortSignal;
  emitEvent: (kind: string, message: string) => void;
  emitLog: (entry: ToolLogInput) => void;
}

export interface RegisteredTool<TSchema extends z.ZodType = z.ZodType> {
  name: string;
  title: string;
  description: string;
  category: string;
  riskLevel: ToolRiskLevel;
  requiresApproval: boolean;
  timeoutMs: number;
  cancellable: boolean;
  auditEvent: string;
  inputSchema: TSchema;
  lockKey?: (input: z.infer<TSchema>) => string | undefined;
  handler: (input: z.infer<TSchema>, execCtx: ToolExecutionContext) => Promise<unknown>;
}
