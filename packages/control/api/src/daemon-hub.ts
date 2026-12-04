import { WebSocket } from "ws";
import {
  DaemonToControlMessageSchema,
  type ControlToDaemonMessage,
  type NodeRecord,
} from "@dsh-ai-game-server/contracts-core";
import type { ControlEventBus } from "./event-bus.js";
import type { ControlStore } from "./store.js";

interface PendingExecution {
  nodeId: string;
  timer: NodeJS.Timeout;
  resolve: (outcome: { ok: boolean; result?: unknown; error?: string }) => void;
}

export class DaemonHub {
  private readonly sockets = new Map<string, WebSocket>();
  private readonly pending = new Map<string, PendingExecution>();

  constructor(
    private readonly store: ControlStore,
    private readonly bus: ControlEventBus,
  ) {}

  attachSocket(webSocket: WebSocket): void {
    let boundNodeId: string | undefined;

    webSocket.on("message", (raw) => {
      this.handleRawMessage(
        webSocket,
        raw.toString("utf8"),
        (id) => { boundNodeId = id; },
        () => boundNodeId,
      );
    });

    webSocket.on("close", () => {
      if (!boundNodeId || this.sockets.get(boundNodeId) !== webSocket) return;
      this.sockets.delete(boundNodeId);
      this.store.markNodeOffline(boundNodeId);
      const updated = this.store.getNode(boundNodeId);
      if (updated) this.bus.publish({ type: "node.updated", data: updated });
      const audit = this.store.addEvent("node.offline", "Daemon 连接已断开", undefined, boundNodeId);
      this.bus.publish({ type: "audit.created", data: audit });

      for (const [taskId, entry] of this.pending.entries()) {
        if (entry.nodeId !== boundNodeId) continue;
        clearTimeout(entry.timer);
        this.pending.delete(taskId);
        entry.resolve({ ok: false, error: "目标 Daemon 在任务执行期间断开连接" });
      }
    });
  }

  isOnline(nodeId: string): boolean {
    const socket = this.sockets.get(nodeId);
    return socket !== undefined && socket.readyState === WebSocket.OPEN;
  }

  dispatchExecution(
    nodeId: string,
    taskId: string,
    toolName: string,
    input: unknown,
    timeoutMs: number,
  ): Promise<{ ok: boolean; result?: unknown; error?: string; timedOut?: boolean }> {
    const socket = this.sockets.get(nodeId);
    if (!socket || socket.readyState !== WebSocket.OPEN) {
      return Promise.resolve({ ok: false, error: "目标 Daemon 当前离线" });
    }

    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.pending.delete(taskId);
        this.sendCancel(nodeId, taskId, "控制中心等待超时");
        resolve({ ok: false, error: `Daemon 执行超时（${Math.round(timeoutMs / 1000)} 秒）`, timedOut: true });
      }, timeoutMs);

      this.pending.set(taskId, { nodeId, timer, resolve });

      const frame: ControlToDaemonMessage = {
        type: "execute",
        taskId,
        toolName,
        input,
        timeoutMs,
      };
      socket.send(JSON.stringify(frame), (error) => {
        if (!error) return;
        clearTimeout(timer);
        this.pending.delete(taskId);
        resolve({ ok: false, error: error.message });
      });
    });
  }

  sendCancel(nodeId: string, taskId: string, reason?: string): boolean {
    const socket = this.sockets.get(nodeId);
    if (!socket || socket.readyState !== WebSocket.OPEN) return false;
    const frame: ControlToDaemonMessage = {
      type: "cancel",
      taskId,
      ...(reason ? { reason } : {}),
    };
    socket.send(JSON.stringify(frame));
    return true;
  }

  close(): void {
    for (const socket of this.sockets.values()) {
      socket.close();
    }
    this.sockets.clear();
    for (const entry of this.pending.values()) {
      clearTimeout(entry.timer);
      entry.resolve({ ok: false, error: "控制中心正在关闭" });
    }
    this.pending.clear();
  }

  private handleRawMessage(
    webSocket: WebSocket,
    raw: string,
    assignNode: (id: string) => void,
    currentNodeId: () => string | undefined,
  ): void {
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(raw);
    } catch {
      return;
    }
    const parsed = DaemonToControlMessageSchema.safeParse(parsedJson);
    if (!parsed.success) return;

    const message = parsed.data;
    if (message.type === "register") {
      const prior = this.store.getNode(message.nodeId);
      const now = new Date().toISOString();
      const node: NodeRecord = {
        id: message.nodeId,
        name: message.name,
        platform: message.platform,
        version: message.version,
        registeredAt: prior?.registeredAt ?? now,
        lastSeenAt: now,
        online: true,
        tools: message.tools,
      };
      const existing = this.sockets.get(node.id);
      if (existing && existing !== webSocket) {
        existing.close(4001, "Node reconnected");
      }
      assignNode(node.id);
      this.sockets.set(node.id, webSocket);
      this.store.upsertNode(node);
      this.bus.publish({ type: "node.updated", data: node });
      const audit = this.store.addEvent(
        "node.registered",
        `Daemon 已注册（${node.tools.length} 个工具）`,
        undefined,
        node.id,
      );
      this.bus.publish({ type: "audit.created", data: audit });
      const ack: ControlToDaemonMessage = { type: "registered", nodeId: node.id };
      webSocket.send(JSON.stringify(ack));
      return;
    }

    if (message.type === "heartbeat") {
      if (currentNodeId() !== message.nodeId || this.sockets.get(message.nodeId) !== webSocket) return;
      this.store.touchNodeHeartbeat(message.nodeId, new Date().toISOString());
      return;
    }

    if (message.type === "event") {
      if (currentNodeId() !== message.nodeId) return;
      const audit = this.store.addEvent(message.kind, message.message, message.taskId, message.nodeId);
      this.bus.publish({ type: "audit.created", data: audit });
      return;
    }

    if (message.type === "log") {
      if (currentNodeId() !== message.nodeId) return;
      this.bus.appendLog({
        at: message.at,
        nodeId: message.nodeId,
        source: message.source,
        level: message.level,
        line: message.line,
        ...(message.instanceId ? { instanceId: message.instanceId } : {}),
      });
      return;
    }

    if (message.type === "result") {
      const entry = this.pending.get(message.taskId);
      if (!entry || entry.nodeId !== currentNodeId()) return;
      clearTimeout(entry.timer);
      this.pending.delete(message.taskId);
      entry.resolve({
        ok: message.ok,
        ...(Object.hasOwn(message, "result") ? { result: message.result } : {}),
        ...(message.error ? { error: message.error } : {}),
      });
    }
  }
}
