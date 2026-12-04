import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type {
  AuditEvent,
  ControlTask,
  NodeRecord,
  TaskSource,
  TaskStatus,
  ToolDescriptor,
  ToolRiskLevel,
} from "@dsh-ai-game-server/contracts-core";

export interface ControlStore {
  init(): void;
  close(): void;
  listNodes(): NodeRecord[];
  getNode(id: string): NodeRecord | undefined;
  upsertNode(node: NodeRecord): void;
  touchNodeHeartbeat(nodeId: string, at: string): void;
  markNodeOffline(nodeId: string): void;
  listTasks(limit?: number): ControlTask[];
  getTask(id: string): ControlTask | undefined;
  createTask(input: {
    nodeId: string;
    toolName: string;
    input: unknown;
    source: TaskSource;
    status: TaskStatus;
    riskLevel: ToolRiskLevel;
    requiresApproval: boolean;
  }): ControlTask;
  updateTask(id: string, status: TaskStatus, details?: { result?: unknown; error?: string }): ControlTask | undefined;
  listEvents(limit?: number): AuditEvent[];
  addEvent(kind: string, message: string, taskId?: string, nodeId?: string, metadata?: Record<string, unknown>): AuditEvent;
}

interface NodeRow {
  id: string;
  name: string;
  platform: string;
  version: string;
  registered_at: string;
  last_seen_at: string;
  online: number;
  tools_json: string;
}

interface TaskRow {
  id: string;
  node_id: string;
  tool_name: string;
  input_json: string;
  source: TaskSource;
  status: TaskStatus;
  risk_level: ToolRiskLevel;
  requires_approval: number;
  created_at: string;
  updated_at: string;
  result_json: string | null;
  error: string | null;
}

interface EventRow {
  id: string;
  at: string;
  kind: string;
  message: string;
  task_id: string | null;
  node_id: string | null;
  metadata_json: string | null;
}

function parseJsonSafe<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function mapNode(row: NodeRow): NodeRecord {
  return {
    id: row.id,
    name: row.name,
    platform: row.platform,
    version: row.version,
    registeredAt: row.registered_at,
    lastSeenAt: row.last_seen_at,
    online: row.online === 1,
    tools: parseJsonSafe<ToolDescriptor[]>(row.tools_json, []),
  };
}

function mapTask(row: TaskRow): ControlTask {
  const result = row.result_json !== null ? parseJsonSafe<unknown>(row.result_json, undefined) : undefined;
  return {
    id: row.id,
    nodeId: row.node_id,
    toolName: row.tool_name,
    input: parseJsonSafe<unknown>(row.input_json, {}),
    source: row.source,
    status: row.status,
    riskLevel: row.risk_level,
    requiresApproval: row.requires_approval === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    ...(result !== undefined ? { result } : {}),
    ...(row.error !== null ? { error: row.error } : {}),
  };
}

function mapEvent(row: EventRow): AuditEvent {
  const metadata = parseJsonSafe<Record<string, unknown> | undefined>(row.metadata_json, undefined);
  return {
    id: row.id,
    at: row.at,
    kind: row.kind,
    message: row.message,
    ...(row.task_id ? { taskId: row.task_id } : {}),
    ...(row.node_id ? { nodeId: row.node_id } : {}),
    ...(metadata ? { metadata } : {}),
  };
}

export class SqliteControlStore implements ControlStore {
  private readonly db: DatabaseSync;

  constructor(dataDir: string) {
    mkdirSync(dataDir, { recursive: true });
    const dbPath = join(dataDir, "control.db");
    this.db = new DatabaseSync(dbPath);
    this.db.exec("PRAGMA journal_mode = WAL;");
    this.db.exec("PRAGMA synchronous = NORMAL;");
    this.db.exec("PRAGMA busy_timeout = 5000;");
  }

  init(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS nodes (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        platform TEXT NOT NULL,
        version TEXT NOT NULL,
        registered_at TEXT NOT NULL,
        last_seen_at TEXT NOT NULL,
        online INTEGER NOT NULL DEFAULT 0,
        tools_json TEXT NOT NULL DEFAULT '[]'
      );

      CREATE TABLE IF NOT EXISTS tasks (
        id TEXT PRIMARY KEY,
        node_id TEXT NOT NULL,
        tool_name TEXT NOT NULL,
        input_json TEXT NOT NULL,
        source TEXT NOT NULL,
        status TEXT NOT NULL,
        risk_level TEXT NOT NULL,
        requires_approval INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        result_json TEXT,
        error TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_tasks_created_at ON tasks(created_at DESC);

      CREATE TABLE IF NOT EXISTS audit_events (
        id TEXT PRIMARY KEY,
        at TEXT NOT NULL,
        kind TEXT NOT NULL,
        message TEXT NOT NULL,
        task_id TEXT,
        node_id TEXT,
        metadata_json TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_audit_events_at ON audit_events(at DESC);
    `);

    const now = new Date().toISOString();
    this.db.prepare("UPDATE nodes SET online = 0 WHERE online = 1").run();
    const stale = this.db
      .prepare("SELECT id, node_id FROM tasks WHERE status IN ('queued', 'running')")
      .all() as Array<{ id: string; node_id: string }>;
    if (stale.length > 0) {
      this.db
        .prepare("UPDATE tasks SET status = 'failed', error = ?, updated_at = ? WHERE status IN ('queued', 'running')")
        .run("控制中心重启，进行中的任务已中断", now);
      for (const item of stale) {
        this.addEvent("task.recovered_failed", "控制中心重启，中断未完成任务", item.id, item.node_id);
      }
    }
  }

  close(): void {
    this.db.close();
  }

  listNodes(): NodeRecord[] {
    const rows = this.db
      .prepare("SELECT * FROM nodes ORDER BY registered_at ASC")
      .all() as unknown as NodeRow[];
    return rows.map(mapNode);
  }

  getNode(id: string): NodeRecord | undefined {
    const row = this.db
      .prepare("SELECT * FROM nodes WHERE id = ?")
      .get(id) as unknown as NodeRow | undefined;
    return row ? mapNode(row) : undefined;
  }

  upsertNode(node: NodeRecord): void {
    this.db
      .prepare(`
        INSERT INTO nodes (id, name, platform, version, registered_at, last_seen_at, online, tools_json)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          name = excluded.name,
          platform = excluded.platform,
          version = excluded.version,
          last_seen_at = excluded.last_seen_at,
          online = excluded.online,
          tools_json = excluded.tools_json
      `)
      .run(
        node.id,
        node.name,
        node.platform,
        node.version,
        node.registeredAt,
        node.lastSeenAt,
        node.online ? 1 : 0,
        JSON.stringify(node.tools),
      );
  }

  touchNodeHeartbeat(nodeId: string, at: string): void {
    this.db
      .prepare("UPDATE nodes SET last_seen_at = ?, online = 1 WHERE id = ?")
      .run(at, nodeId);
  }

  markNodeOffline(nodeId: string): void {
    this.db.prepare("UPDATE nodes SET online = 0 WHERE id = ?").run(nodeId);
  }

  listTasks(limit = 200): ControlTask[] {
    const rows = this.db
      .prepare("SELECT * FROM tasks ORDER BY created_at DESC LIMIT ?")
      .all(limit) as unknown as TaskRow[];
    return rows.map(mapTask);
  }

  getTask(id: string): ControlTask | undefined {
    const row = this.db
      .prepare("SELECT * FROM tasks WHERE id = ?")
      .get(id) as unknown as TaskRow | undefined;
    return row ? mapTask(row) : undefined;
  }

  createTask(input: {
    nodeId: string;
    toolName: string;
    input: unknown;
    source: TaskSource;
    status: TaskStatus;
    riskLevel: ToolRiskLevel;
    requiresApproval: boolean;
  }): ControlTask {
    const now = new Date().toISOString();
    const id = randomUUID();
    this.db
      .prepare(`
        INSERT INTO tasks (
          id, node_id, tool_name, input_json, source, status,
          risk_level, requires_approval, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        id,
        input.nodeId,
        input.toolName,
        JSON.stringify(input.input ?? {}),
        input.source,
        input.status,
        input.riskLevel,
        input.requiresApproval ? 1 : 0,
        now,
        now,
      );
    return {
      id,
      nodeId: input.nodeId,
      toolName: input.toolName,
      input: input.input ?? {},
      source: input.source,
      status: input.status,
      riskLevel: input.riskLevel,
      requiresApproval: input.requiresApproval,
      createdAt: now,
      updatedAt: now,
    };
  }

  updateTask(
    id: string,
    status: TaskStatus,
    details?: { result?: unknown; error?: string },
  ): ControlTask | undefined {
    const existing = this.getTask(id);
    if (!existing) return undefined;
    const now = new Date().toISOString();
    const hasResult = details !== undefined && Object.hasOwn(details, "result");
    const nextResultJson = hasResult
      ? JSON.stringify(details.result)
      : existing.result !== undefined
        ? JSON.stringify(existing.result)
        : null;
    const nextError = details?.error !== undefined ? details.error : (existing.error ?? null);

    this.db
      .prepare("UPDATE tasks SET status = ?, updated_at = ?, result_json = ?, error = ? WHERE id = ?")
      .run(status, now, nextResultJson, nextError, id);

    return this.getTask(id);
  }

  listEvents(limit = 300): AuditEvent[] {
    const rows = this.db
      .prepare("SELECT * FROM audit_events ORDER BY at DESC LIMIT ?")
      .all(limit) as unknown as EventRow[];
    return rows.map(mapEvent);
  }

  addEvent(
    kind: string,
    message: string,
    taskId?: string,
    nodeId?: string,
    metadata?: Record<string, unknown>,
  ): AuditEvent {
    const event: AuditEvent = {
      id: randomUUID(),
      at: new Date().toISOString(),
      kind,
      message,
      ...(taskId ? { taskId } : {}),
      ...(nodeId ? { nodeId } : {}),
      ...(metadata ? { metadata } : {}),
    };
    this.db
      .prepare(`
        INSERT INTO audit_events (id, at, kind, message, task_id, node_id, metadata_json)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        event.id,
        event.at,
        event.kind,
        event.message,
        taskId ?? null,
        nodeId ?? null,
        metadata ? JSON.stringify(metadata) : null,
      );
    return event;
  }
}
