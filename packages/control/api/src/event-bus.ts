import { randomUUID } from "node:crypto";
import type { AuditEvent, ControlTask, LogEntry, NodeRecord } from "@dsh-ai-game-server/contracts-core";

export type StreamPayload =
  | { type: "node.updated"; data: NodeRecord }
  | { type: "task.updated"; data: ControlTask }
  | { type: "audit.created"; data: AuditEvent }
  | { type: "log.appended"; data: LogEntry };

type Listener = (payload: StreamPayload) => void;

const MAX_RECENT_LOGS = 1000;

export class ControlEventBus {
  private readonly listeners = new Set<Listener>();
  private readonly logs: LogEntry[] = [];

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  publish(payload: StreamPayload): void {
    for (const listener of this.listeners) {
      try {
        listener(payload);
      } catch {
        // Ignore broken stream listeners.
      }
    }
  }

  appendLog(entry: Omit<LogEntry, "id">): LogEntry {
    const full: LogEntry = { id: randomUUID(), ...entry };
    this.logs.push(full);
    if (this.logs.length > MAX_RECENT_LOGS) {
      this.logs.splice(0, this.logs.length - MAX_RECENT_LOGS);
    }
    this.publish({ type: "log.appended", data: full });
    return full;
  }

  listLogs(limit = 200, instanceId?: string): LogEntry[] {
    const source = instanceId
      ? this.logs.filter((item) => item.instanceId === instanceId)
      : this.logs;
    return source.slice(-Math.max(1, Math.min(limit, MAX_RECENT_LOGS)));
  }
}
