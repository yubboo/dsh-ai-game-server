import {
  isReadOnlyTool,
  type ControlTask,
  type TaskSource,
  type ToolDescriptor,
  type ToolExecutionResponse,
} from "@dsh-ai-game-server/contracts-core";
import type { ControlEventBus } from "./event-bus.js";
import type { DaemonHub } from "./daemon-hub.js";
import type { ControlStore } from "./store.js";

export class HttpStatusError extends Error {
  constructor(public readonly statusCode: number, message: string) {
    super(message);
  }
}

export class TaskOrchestrator {
  constructor(
    private readonly store: ControlStore,
    private readonly hub: DaemonHub,
    private readonly bus: ControlEventBus,
  ) {}

  listAllTools(): Array<ToolDescriptor & { nodeIds: string[] }> {
    const byName = new Map<string, ToolDescriptor & { nodeIds: string[] }>();
    for (const node of this.store.listNodes()) {
      for (const tool of node.tools) {
        const existing = byName.get(tool.name);
        if (!existing) {
          byName.set(tool.name, { ...tool, nodeIds: [node.id] });
        } else if (!existing.nodeIds.includes(node.id)) {
          existing.nodeIds.push(node.id);
        }
      }
    }
    return [...byName.values()];
  }

  findToolOnNode(nodeId: string, toolName: string): ToolDescriptor {
    const node = this.store.getNode(nodeId);
    if (!node) {
      throw new HttpStatusError(404, `找不到节点 ${nodeId}`);
    }
    const descriptor = node.tools.find((item) => item.name === toolName);
    if (!descriptor) {
      throw new HttpStatusError(400, `节点 ${node.name} 未注册工具 ${toolName}`);
    }
    return descriptor;
  }

  async submitTool(
    nodeId: string,
    toolName: string,
    input: unknown,
    source: TaskSource,
    options?: { waitForResult?: boolean },
  ): Promise<ToolExecutionResponse> {
    const descriptor = this.findToolOnNode(nodeId, toolName);
    const approvalRequired = descriptor.requiresApproval;

    const task = this.store.createTask({
      nodeId,
      toolName,
      input,
      source,
      status: approvalRequired ? "pending-approval" : "queued",
      riskLevel: descriptor.riskLevel,
      requiresApproval: approvalRequired,
    });
    this.bus.publish({ type: "task.updated", data: task });
    const audit = this.store.addEvent(
      approvalRequired ? "task.approval_requested" : "task.queued",
      `${descriptor.title}（${toolName}）任务已创建`,
      task.id,
      nodeId,
      { source, riskLevel: descriptor.riskLevel },
    );
    this.bus.publish({ type: "audit.created", data: audit });

    if (approvalRequired) {
      return { task, approvalRequired: true };
    }

    const shouldWait = options?.waitForResult ?? isReadOnlyTool(descriptor);
    const runPromise = this.runTask(task.id, descriptor);
    if (!shouldWait) {
      void runPromise;
      return { task, approvalRequired: false };
    }

    const completed = await runPromise;
    return { task: completed, approvalRequired: false };
  }

  approveTask(taskId: string): ControlTask {
    const task = this.store.getTask(taskId);
    if (!task) throw new HttpStatusError(404, "找不到任务");
    if (task.status !== "pending-approval") throw new HttpStatusError(409, "任务当前不处于等待审批状态");

    const descriptor = this.findToolOnNode(task.nodeId, task.toolName);
    const queued = this.store.updateTask(task.id, "queued")!;
    this.bus.publish({ type: "task.updated", data: queued });
    const audit = this.store.addEvent("task.approved", `用户批准了 ${task.toolName}`, task.id, task.nodeId);
    this.bus.publish({ type: "audit.created", data: audit });
    void this.runTask(task.id, descriptor);
    return queued;
  }

  rejectTask(taskId: string): ControlTask {
    const task = this.store.getTask(taskId);
    if (!task) throw new HttpStatusError(404, "找不到任务");
    if (task.status !== "pending-approval") throw new HttpStatusError(409, "任务当前不处于等待审批状态");

    const rejected = this.store.updateTask(task.id, "rejected")!;
    this.bus.publish({ type: "task.updated", data: rejected });
    const audit = this.store.addEvent("task.rejected", `用户拒绝了 ${task.toolName}`, task.id, task.nodeId);
    this.bus.publish({ type: "audit.created", data: audit });
    return rejected;
  }

  cancelTask(taskId: string, reason = "用户取消任务"): ControlTask {
    const task = this.store.getTask(taskId);
    if (!task) throw new HttpStatusError(404, "找不到任务");
    if (task.status !== "pending-approval" && task.status !== "queued" && task.status !== "running") {
      throw new HttpStatusError(409, "当前任务状态不可取消");
    }

    if (task.status === "running") {
      this.hub.sendCancel(task.nodeId, task.id, reason);
    }
    const cancelled = this.store.updateTask(task.id, "cancelled", { error: reason })!;
    this.bus.publish({ type: "task.updated", data: cancelled });
    const audit = this.store.addEvent("task.cancelled", `${task.toolName} 已取消：${reason}`, task.id, task.nodeId);
    this.bus.publish({ type: "audit.created", data: audit });
    return cancelled;
  }

  private async runTask(taskId: string, descriptor: ToolDescriptor): Promise<ControlTask> {
    const running = this.store.updateTask(taskId, "running");
    if (!running) {
      throw new HttpStatusError(404, "找不到任务");
    }
    this.bus.publish({ type: "task.updated", data: running });

    const outcome = await this.hub.dispatchExecution(
      running.nodeId,
      running.id,
      running.toolName,
      running.input,
      descriptor.timeoutMs,
    );

    const latest = this.store.getTask(taskId);
    if (latest?.status === "cancelled") {
      return latest;
    }

    const nextStatus = outcome.ok ? "succeeded" : outcome.timedOut ? "timed-out" : "failed";
    const finished = this.store.updateTask(
      taskId,
      nextStatus,
      outcome.ok
        ? { result: outcome.result }
        : { error: outcome.error ?? "Daemon 执行失败" },
    )!;
    this.bus.publish({ type: "task.updated", data: finished });
    const audit = this.store.addEvent(
      outcome.ok ? "task.succeeded" : outcome.timedOut ? "task.timed_out" : "task.failed",
      outcome.ok ? `${running.toolName} 执行完成` : (finished.error ?? `${running.toolName} 执行失败`),
      finished.id,
      finished.nodeId,
    );
    this.bus.publish({ type: "audit.created", data: audit });
    return finished;
  }
}
