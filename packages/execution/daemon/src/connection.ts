import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { hostname } from "node:os";
import { join } from "node:path";
import { Context, Service } from "cordis";
import WebSocket from "ws";
import {
  ControlToDaemonMessageSchema,
  type DaemonToControlMessage,
} from "@dsh-ai-game-server/contracts-core";
import type { ToolLogInput } from "./types.js";

export interface ControlLinkConfig {
  controlUrl: string;
  dataDir: string;
  token?: string;
  nodeName?: string;
  version?: string;
}

export class ControlLinkService extends Service {
  static readonly name = "controlLink";
  static readonly inject = ["toolRegistry"];

  private socket: WebSocket | undefined;
  private heartbeat: NodeJS.Timeout | undefined;
  private reconnect: NodeJS.Timeout | undefined;
  private closed = false;
  private connecting = false;
  private failures = 0;
  private nodeId: string | undefined;
  private disposeRegistryListener: (() => void) | undefined;

  constructor(ctx: Context, private readonly linkConfig: ControlLinkConfig) {
    super(ctx, "controlLink", true);
  }

  protected override start(): void {
    this.closed = false;
    this.disposeRegistryListener = this.ctx.toolRegistry.onChange(() => {
      if (this.socket?.readyState === WebSocket.OPEN && this.nodeId) {
        this.sendRegister(this.nodeId);
      }
    });
    void this.connect();
  }

  protected override stop(): void {
    this.closed = true;
    this.disposeRegistryListener?.();
    this.disposeRegistryListener = undefined;
    if (this.heartbeat) clearInterval(this.heartbeat);
    if (this.reconnect) clearTimeout(this.reconnect);
    this.heartbeat = undefined;
    this.reconnect = undefined;
    this.socket?.removeAllListeners();
    this.socket?.close();
    this.socket = undefined;
  }

  emitEvent(kind: string, message: string, taskId?: string): void {
    if (!this.nodeId) return;
    this.send({
      type: "event",
      nodeId: this.nodeId,
      kind,
      message: message.slice(0, 4_000),
      ...(taskId ? { taskId } : {}),
    });
  }

  emitLog(entry: ToolLogInput): void {
    if (!this.nodeId) return;
    this.send({
      type: "log",
      nodeId: this.nodeId,
      source: entry.source,
      level: entry.level ?? "info",
      line: entry.line.slice(0, 4_000),
      at: new Date().toISOString(),
      ...(entry.instanceId ? { instanceId: entry.instanceId } : {}),
    });
  }

  private async connect(): Promise<void> {
    if (this.closed || this.connecting) return;
    this.connecting = true;
    try {
      const token = await this.getToken();
      const nodeId = await this.getNodeId();
      this.nodeId = nodeId;
      const socket = new WebSocket(this.linkConfig.controlUrl, {
        headers: { Authorization: "Bearer " + token },
        maxPayload: 2_000_000,
      });
      this.socket = socket;
      socket.on("open", () => {
        this.failures = 0;
        this.sendRegister(nodeId);
        this.heartbeat = setInterval(() => {
          this.send({ type: "heartbeat", nodeId });
        }, 10_000);
      });
      socket.on("message", (raw) => {
        void this.handleMessage(raw.toString("utf8"));
      });
      socket.on("close", () => {
        if (this.heartbeat) clearInterval(this.heartbeat);
        this.heartbeat = undefined;
        if (this.socket === socket) this.socket = undefined;
        this.scheduleReconnect();
      });
      socket.on("error", () => {
        socket.close();
      });
    } catch {
      this.scheduleReconnect();
    } finally {
      this.connecting = false;
    }
  }

  private sendRegister(nodeId: string): void {
    this.send({
      type: "register",
      nodeId,
      name: this.linkConfig.nodeName ?? hostname(),
      platform: process.platform,
      version: this.linkConfig.version ?? "0.1.0",
      tools: this.ctx.toolRegistry.listDescriptors(),
    });
  }

  private async handleMessage(raw: string): Promise<void> {
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(raw);
    } catch {
      return;
    }
    const parsed = ControlToDaemonMessageSchema.safeParse(parsedJson);
    if (!parsed.success) return;

    const message = parsed.data;
    if (message.type === "registered") return;
    if (message.type === "cancel") {
      this.ctx.toolRegistry.cancel(message.taskId, message.reason);
      return;
    }

    try {
      const result = await this.ctx.toolRegistry.execute(
        message.taskId,
        message.toolName,
        message.input,
        message.timeoutMs,
        {
          emitEvent: (kind, text, taskId) => this.emitEvent(kind, text, taskId),
          emitLog: (entry) => this.emitLog(entry),
        },
      );
      this.send({
        type: "result",
        taskId: message.taskId,
        ok: true,
        result,
      });
    } catch (error) {
      this.send({
        type: "result",
        taskId: message.taskId,
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      });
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

  private send(message: DaemonToControlMessage): void {
    if (this.socket?.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify(message));
    }
  }

  private async getToken(): Promise<string> {
    if (this.linkConfig.token) return this.linkConfig.token;
    const token = (await readFile(join(this.linkConfig.dataDir, "control.token"), "utf8")).trim();
    if (!token) throw new Error("Control token is empty");
    return token;
  }

  private async getNodeId(): Promise<string> {
    await mkdir(this.linkConfig.dataDir, { recursive: true });
    const path = join(this.linkConfig.dataDir, "node-id");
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

declare module "cordis" {
  interface Context {
    controlLink: ControlLinkService;
  }
}
