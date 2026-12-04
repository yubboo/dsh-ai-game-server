import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { AuditEvent, ControlTask, NodeRecord, TaskStatus, ToolName } from "@ai-game-server/contracts-core";

interface StoreState {
  nodes: NodeRecord[];
  tasks: ControlTask[];
  events: AuditEvent[];
}

const emptyState = (): StoreState => ({ nodes: [], tasks: [], events: [] });

export class ControlStore {
  private state: StoreState = emptyState();
  private writes: Promise<void> = Promise.resolve();
  private readonly statePath: string;

  constructor(private readonly dataDir: string) {
    this.statePath = join(dataDir, "control-state.json");
  }

  async load(): Promise<void> {
    await mkdir(this.dataDir, { recursive: true });
    try {
      const parsed = JSON.parse(await readFile(this.statePath, "utf8")) as Partial<StoreState>;
      this.state = {
        nodes: Array.isArray(parsed.nodes) ? parsed.nodes : [],
        tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
        events: Array.isArray(parsed.events) ? parsed.events : [],
      };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      this.state = emptyState();
    }
  }

  listNodes(): NodeRecord[] {
    return this.state.nodes.map((node) => ({ ...node }));
  }

  listTasks(): ControlTask[] {
    return this.state.tasks.map((task) => ({ ...task })).reverse();
  }

  getTask(id: string): ControlTask | undefined {
    const task = this.state.tasks.find((item) => item.id === id);
    return task ? { ...task } : undefined;
  }

  listEvents(): AuditEvent[] {
    return this.state.events.slice().reverse();
  }

  async upsertNode(node: NodeRecord): Promise<void> {
    const index = this.state.nodes.findIndex((item) => item.id === node.id);
    if (index < 0) this.state.nodes.push(node);
    else this.state.nodes[index] = node;
    await this.persist();
  }

  async markNodeOffline(nodeId: string): Promise<void> {
    const node = this.state.nodes.find((item) => item.id === nodeId);
    if (!node) return;
    node.online = false;
    await this.persist();
  }

  async createTask(nodeId: string, toolName: ToolName, input: unknown, source: "manual" | "dsh", status: TaskStatus): Promise<ControlTask> {
    const now = new Date().toISOString();
    const task: ControlTask = { id: randomUUID(), nodeId, toolName, input, source, status, createdAt: now, updatedAt: now };
    this.state.tasks.push(task);
    await this.persist();
    return { ...task };
  }

  async updateTask(id: string, status: TaskStatus, details?: { result?: unknown; error?: string }): Promise<ControlTask | undefined> {
    const task = this.state.tasks.find((item) => item.id === id);
    if (!task) return undefined;
    task.status = status;
    task.updatedAt = new Date().toISOString();
    if (details && Object.hasOwn(details, "result")) task.result = details.result;
    if (details && details.error !== undefined) task.error = details.error;
    await this.persist();
    return { ...task };
  }

  async addEvent(kind: string, message: string, taskId?: string, nodeId?: string): Promise<AuditEvent> {
    const event: AuditEvent = {
      id: randomUUID(),
      at: new Date().toISOString(),
      kind,
      message,
      ...(taskId ? { taskId } : {}),
      ...(nodeId ? { nodeId } : {}),
    };
    this.state.events.push(event);
    if (this.state.events.length > 1000) this.state.events.splice(0, this.state.events.length - 1000);
    await this.persist();
    return { ...event };
  }

  private persist(): Promise<void> {
    const snapshot = JSON.stringify(this.state, null, 2);
    this.writes = this.writes.then(async () => {
      const temporary = this.statePath + ".tmp";
      await writeFile(temporary, snapshot, "utf8");
      await rename(temporary, this.statePath);
    });
    return this.writes;
  }
}
