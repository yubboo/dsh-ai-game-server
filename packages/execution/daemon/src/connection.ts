import { randomUUID } from "node:crypto";
import { hostname } from "node:os";
import { join } from "node:path";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import WebSocket from "ws";
import type { ToolName } from "@ai-game-server/contracts-core";

interface ExecuteMessage {
  type: "execute";
  taskId: string;
  toolName: ToolName;
  input: unknown;
}

export interface ControlConnectionOptions {
  controlUrl: string;
  dataDir: string;
  token?: string;
  onExecute: (toolName: ToolName, input: unknown) => Promise<unknown>;
}

export class ControlConnection {
  private socket: WebSocket | undefined;
  private heartbeat: NodeJS.Timeout | undefined;
  private reconnect: NodeJS.Timeout | undefined;
  private closed = false;
  private connecting = false;
  private failures = 0;
  private nodeId?: string;

  constructor(private readonly options: ControlConnectionOptions) {}

  start(): void {
    this.closed = false;
    void this.connect();
  }

  async close(): Promise<void> {
    this.closed = true;
    if (this.heartbeat) clearInterval(this.heartbeat);
    if (this.reconnect) clearTimeout(this.reconnect);
    this.socket?.removeAllListeners();
    this.socket?.close();
    this.socket = undefined;
  }

  emitEvent(kind: string, message: string): void {
    this.send({ type: "event", nodeId: this.nodeId, kind, message: message.slice(0, 4000) });
  }

  private async connect(): Promise<void> {
    if (this.closed || this.connecting) return;
    this.connecting = true;
    try {
      const token = await this.getToken();
      const nodeId = await this.getNodeId();
      this.nodeId = nodeId;
      const socket = new WebSocket(this.options.controlUrl, {
        headers: { Authorization: "Bearer " + token },
        maxPayload: 1_000_000,
      });
      this.socket = socket;
      socket.on("open", () => {
        this.failures = 0;
        this.send({
          type: "register",
          nodeId,
          name: hostname(),
          platform: process.platform,
          version: "0.1.0",
        });
        this.heartbeat = setInterval(() => this.send({ type: "heartbeat", nodeId }), 10_000);
      });
      socket.on("message", (raw) => { void this.handleMessage(raw.toString("utf8"), socket); });
      socket.on("close", () => {
        if (this.heartbeat) clearInterval(this.heartbeat);
        this.heartbeat = undefined;
        if (this.socket === socket) this.socket = undefined;
        this.scheduleReconnect();
      });
      socket.on("error", () => socket.close());
    } catch {
      this.scheduleReconnect();
    } finally {
      this.connecting = false;
    }
  }

  private async handleMessage(raw: string, socket: WebSocket): Promise<void> {
    let message: Record<string, unknown>;
    try { message = JSON.parse(raw) as Record<string, unknown>; } catch { return; }
    if (message.type !== "execute" || typeof message.taskId !== "string" || typeof message.toolName !== "string") return;
    const execute = message as unknown as ExecuteMessage;
    try {
      const result = await this.options.onExecute(execute.toolName, execute.input);
      socket.send(JSON.stringify({ type: "result", taskId: execute.taskId, ok: true, result }));
    } catch (error) {
      socket.send(JSON.stringify({
        type: "result",
        taskId: execute.taskId,
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      }));
    }
  }

  private scheduleReconnect(): void {
    if (this.closed || this.reconnect) return;
    this.failures += 1;
    const delay = Math.min(30_000, 500 * 2 ** Math.min(this.failures - 1, 6));
    this.reconnect = setTimeout(() => {
      this.reconnect = undefined;
      void this.connect();
    }, delay);
  }

  private send(message: unknown): void {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(message));
  }

  private async getToken(): Promise<string> {
    if (this.options.token) return this.options.token;
    const token = (await readFile(join(this.options.dataDir, "control.token"), "utf8")).trim();
    if (!token) throw new Error("Control token is empty");
    return token;
  }

  private async getNodeId(): Promise<string> {
    await mkdir(this.options.dataDir, { recursive: true });
    const path = join(this.options.dataDir, "node-id");
    try {
      return (await readFile(path, "utf8")).trim();
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      const id = randomUUID();
      try {
        await writeFile(path, id, { encoding: "utf8", flag: "wx" });
        return id;
      } catch (writeError) {
        if ((writeError as NodeJS.ErrnoException).code !== "EEXIST") throw writeError;
        return (await readFile(path, "utf8")).trim();
      }
    }
  }
}
