import { randomBytes, timingSafeEqual } from "node:crypto";
import { createServer as createHttpServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { createServer as createHttpsServer } from "node:https";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { extname, join, resolve, sep } from "node:path";
import { WebSocket, WebSocketServer } from "ws";
import { z } from "zod";
import { parseToolInput, ToolNameSchema, toolNeedsApproval, type AuditEvent, type NodeRecord, type ToolName, type ToolResponse } from "@ai-game-server/contracts-core";
import { DshGateway } from "@ai-game-server/dsh-adapter";
import { ControlStore } from "./store.js";
import { GameMcpEndpoint } from "./mcp.js";

export interface ControlCenterOptions {
  dataDir: string;
  host?: string;
  port?: number;
  token?: string;
  tls?: { key: string; cert: string };
  mcpUrl?: string;
  dshProvider?: string;
  dshModel?: string;
  webRoot?: string;
}

interface PendingReply { timer: NodeJS.Timeout }

function isLocalHost(host: string): boolean {
  return host === "localhost" || host === "127.0.0.1" || host === "::1";
}

function authorized(request: IncomingMessage, expected: string): boolean {
  const header = request.headers.authorization;
  if (!header?.startsWith("Bearer ")) return false;
  const supplied = Buffer.from(header.slice(7));
  const actual = Buffer.from(expected);
  return supplied.length === actual.length && timingSafeEqual(supplied, actual);
}

async function readBody(request: IncomingMessage, limit = 1_000_000): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    const part = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += part.length;
    if (size > limit) throw new Error("Request body is too large");
    chunks.push(part);
  }
  if (size === 0) return {};
  return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
}

function reply(response: ServerResponse, status: number, value: unknown): void {
  const body = JSON.stringify(value);
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Cache-Control": "no-store",
  });
  response.end(body);
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

async function getToken(dataDir: string, provided?: string): Promise<string> {
  if (provided) return provided;
  const path = join(dataDir, "control.token");
  try {
    return (await readFile(path, "utf8")).trim();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    const token = randomBytes(32).toString("hex");
    await writeFile(path, token, { encoding: "utf8", flag: "wx", mode: 0o600 });
    return token;
  }
}

export async function startControlCenter(options: ControlCenterOptions) {
  const host = options.host ?? "127.0.0.1";
  const port = options.port ?? 4310;
  if (!options.tls && !isLocalHost(host)) {
    throw new Error("非本机监听必须配置 TLS 证书与密钥");
  }
  await mkdir(options.dataDir, { recursive: true });
  const token = await getToken(options.dataDir, options.token);
  const store = new ControlStore(options.dataDir);
  await store.load();
  for (const node of store.listNodes()) {
    if (node.online) await store.upsertNode({ ...node, online: false });
  }

  const dsh = new DshGateway({
    dshHome: join(options.dataDir, "dsh-home"),
    patchFile: join(options.dataDir, "dsh-profile.patch.yml"),
    mcpUrl: options.mcpUrl ?? "http://127.0.0.1:" + port + "/mcp",
    token,
    ...(options.dshProvider ? { provider: options.dshProvider } : {}),
    ...(options.dshModel ? { model: options.dshModel } : {}),
  });
  const sockets = new Map<string, WebSocket>();
  const pending = new Map<string, PendingReply>();
  let server: Server;

  const submitTool = async (nodeId: string, toolName: ToolName, input: unknown, source: "manual" | "dsh"): Promise<ToolResponse> => {
    const validatedInput = parseToolInput(toolName, input);
    const approvalRequired = toolNeedsApproval(toolName);
    const task = await store.createTask(nodeId, toolName, validatedInput, source, approvalRequired ? "pending-approval" : "queued");
    await store.addEvent(approvalRequired ? "task.approval_requested" : "task.queued", toolName + " 任务已创建", task.id, nodeId);
    if (!approvalRequired) void dispatchTask(task.id);
    return { task, approvalRequired };
  };

  const mcp = new GameMcpEndpoint(submitTool, () => store.listNodes());

  const handleRequest = async (request: IncomingMessage, response: ServerResponse): Promise<void> => {
    const url = new URL(request.url ?? "/", "http://localhost");
    try {
      if (request.method === "GET" && url.pathname === "/api/health") {
        reply(response, 200, { ok: true });
        return;
      }
      if (request.method === "GET" && url.pathname === "/api/bootstrap") {
        reply(response, 200, { authenticationRequired: true });
        return;
      }
      if (request.method === "GET" && options.webRoot && (url.pathname === "/" || url.pathname.startsWith("/assets/"))) {
        const root = resolve(options.webRoot);
        const relative = url.pathname === "/" ? "index.html" : url.pathname.slice(1);
        const filePath = resolve(root, relative);
        if (filePath === root || !filePath.startsWith(root + sep)) {
          reply(response, 404, { error: "找不到静态文件" });
          return;
        }
        try {
          const data = await readFile(filePath);
          const extension = extname(filePath).toLowerCase();
          const contentType = extension === ".html" ? "text/html; charset=utf-8"
            : extension === ".js" ? "text/javascript; charset=utf-8"
            : extension === ".css" ? "text/css; charset=utf-8"
            : extension === ".svg" ? "image/svg+xml"
            : extension === ".woff2" ? "font/woff2"
            : "application/octet-stream";
          response.writeHead(200, { "Content-Type": contentType, "Cache-Control": "no-cache" });
          response.end(data);
        } catch {
          reply(response, 404, { error: "找不到静态文件" });
        }
        return;
      }
      if (!authorized(request, token)) {
        reply(response, 401, { error: "需要有效的项目访问令牌" });
        return;
      }
      if (url.pathname === "/mcp") {
        const body = request.method === "POST" ? await readBody(request) : undefined;
        await mcp.handle(request, response, body);
        return;
      }
      if (request.method === "GET" && url.pathname === "/api/nodes") {
        reply(response, 200, { nodes: store.listNodes() });
        return;
      }
      if (request.method === "GET" && url.pathname === "/api/tasks") {
        reply(response, 200, { tasks: store.listTasks() });
        return;
      }
      if (request.method === "GET" && url.pathname === "/api/events") {
        reply(response, 200, { events: store.listEvents() });
        return;
      }
      if (request.method === "GET" && url.pathname === "/api/ai/status") {
        reply(response, 200, dsh.status());
        return;
      }
      if (request.method === "POST" && url.pathname === "/api/ai/chat") {
        const body = z.object({ message: z.string().min(1).max(20_000), sessionId: z.string().optional() }).parse(await readBody(request));
        const result = await dsh.chat(body.message, body.sessionId);
        reply(response, 200, result);
        return;
      }
      if (request.method === "POST" && url.pathname === "/api/tools/execute") {
        const body = z.object({
          nodeId: z.string().min(1),
          toolName: ToolNameSchema,
          input: z.unknown(),
        }).parse(await readBody(request));
        const result = await submitTool(body.nodeId, body.toolName, body.input, "manual");
        reply(response, 202, result);
        return;
      }
      const approval = url.pathname.match(/^\/api\/tasks\/([a-f0-9-]+)\/(approve|reject)$/);
      if (request.method === "POST" && approval) {
        const task = store.getTask(approval[1]!);
        if (!task) { reply(response, 404, { error: "找不到任务" }); return; }
        if (task.status !== "pending-approval") { reply(response, 409, { error: "任务当前不等待审批" }); return; }
        if (approval[2] === "reject") {
          const rejected = await store.updateTask(task.id, "rejected");
          await store.addEvent("task.rejected", "用户拒绝了 " + task.toolName, task.id, task.nodeId);
          reply(response, 200, { task: rejected });
          return;
        }
        const queued = await store.updateTask(task.id, "queued");
        await store.addEvent("task.approved", "用户批准了 " + task.toolName, task.id, task.nodeId);
        void dispatchTask(task.id);
        reply(response, 202, { task: queued });
        return;
      }
      if (request.method === "GET" && url.pathname === "/" && options.webRoot) {
        try {
          const page = await readFile(join(options.webRoot, "index.html"));
          response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
          response.end(page);
        } catch {
          reply(response, 503, { error: "管理界面尚未构建，请在开发模式访问 127.0.0.1:5173" });
        }
        return;
      }
      reply(response, 404, { error: "找不到接口" });
    } catch (error) {
      const status = error instanceof z.ZodError ? 400 : errorText(error) === "Unknown MCP session" ? 404 : 500;
      if (!response.headersSent) reply(response, status, { error: errorText(error) });
      else response.end();
    }
  };

  server = options.tls
    ? createHttpsServer(options.tls, (request, response) => { void handleRequest(request, response); })
    : createHttpServer((request, response) => { void handleRequest(request, response); });
  const webSockets = new WebSocketServer({ noServer: true });

  server.on("upgrade", (request, socket, head) => {
    const url = new URL(request.url ?? "/", "http://localhost");
    if (url.pathname !== "/daemon" || !authorized(request, token)) {
      socket.write("HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n");
      socket.destroy();
      return;
    }
    webSockets.handleUpgrade(request, socket, head, (webSocket) => {
      webSockets.emit("connection", webSocket, request);
    });
  });

  webSockets.on("connection", (webSocket) => {
    let nodeId: string | undefined;
    webSocket.on("message", (raw) => {
      void handleNodeMessage(webSocket, raw.toString("utf8"), (value) => { nodeId = value; }, () => nodeId);
    });
    webSocket.on("close", () => {
      if (!nodeId || sockets.get(nodeId) !== webSocket) return;
      sockets.delete(nodeId);
      void store.markNodeOffline(nodeId);
      void store.addEvent("node.offline", "Daemon 已断开", undefined, nodeId);
    });
  });

  async function handleNodeMessage(
    webSocket: WebSocket,
    raw: string,
    assignNode: (id: string) => void,
    currentNodeId: () => string | undefined,
  ): Promise<void> {
    let message: Record<string, unknown>;
    try { message = JSON.parse(raw) as Record<string, unknown>; } catch { return; }
    if (message.type === "register" && typeof message.nodeId === "string") {
      const prior = store.listNodes().find((node) => node.id === message.nodeId);
      const now = new Date().toISOString();
      const node: NodeRecord = {
        id: message.nodeId,
        name: typeof message.name === "string" ? message.name.slice(0, 100) : message.nodeId,
        platform: typeof message.platform === "string" ? message.platform : "unknown",
        version: typeof message.version === "string" ? message.version : "unknown",
        registeredAt: prior?.registeredAt ?? now,
        lastSeenAt: now,
        online: true,
      };
      const existingSocket = sockets.get(node.id);
      if (existingSocket && existingSocket !== webSocket) existingSocket.close(4001, "Node reconnected");
      assignNode(node.id);
      sockets.set(node.id, webSocket);
      await store.upsertNode(node);
      await store.addEvent("node.registered", "Daemon 已注册", undefined, node.id);
      webSocket.send(JSON.stringify({ type: "registered", nodeId: node.id }));
      return;
    }
    if (message.type === "heartbeat" && typeof message.nodeId === "string" && currentNodeId() === message.nodeId && sockets.get(message.nodeId) === webSocket) {
      const node = store.listNodes().find((item) => item.id === message.nodeId);
      if (node) await store.upsertNode({ ...node, lastSeenAt: new Date().toISOString(), online: true });
      return;
    }
    if (message.type === "event" && typeof message.nodeId === "string" && currentNodeId() === message.nodeId && typeof message.message === "string") {
      await store.addEvent(typeof message.kind === "string" ? message.kind : "daemon.event", message.message.slice(0, 4000), undefined, message.nodeId);
      return;
    }
    if (message.type === "result" && typeof message.taskId === "string") {
      const taskId = message.taskId;
      const currentTask = store.getTask(taskId);
      if (!currentNodeId() || !currentTask || currentTask.nodeId !== currentNodeId()) return;
      const ok = message.ok === true;
      const result = ok ? await store.updateTask(taskId, "succeeded", { result: message.result }) : await store.updateTask(taskId, "failed", { error: typeof message.error === "string" ? message.error : "Daemon 执行失败" });
      if (result) {
        await store.addEvent(ok ? "task.succeeded" : "task.failed", ok ? "工具执行完成" : result.error ?? "工具执行失败", taskId, result.nodeId);
      }
      const replyPending = pending.get(taskId);
      if (replyPending) {
        clearTimeout(replyPending.timer);
        pending.delete(taskId);
      }
    }
  }

  async function dispatchTask(taskId: string): Promise<void> {
    const task = store.getTask(taskId);
    if (!task) return;
    const socket = sockets.get(task.nodeId);
    if (!socket || socket.readyState !== WebSocket.OPEN) {
      await store.updateTask(taskId, "failed", { error: "目标 Daemon 当前离线" });
      await store.addEvent("task.failed", "目标 Daemon 当前离线", taskId, task.nodeId);
      return;
    }
    await store.updateTask(taskId, "running");
    const message = JSON.stringify({ type: "execute", taskId, toolName: task.toolName, input: task.input });
    const timer = setTimeout(() => {
      pending.delete(taskId);
      void store.updateTask(taskId, "failed", { error: "Daemon 执行超时" });
      void store.addEvent("task.failed", "Daemon 执行超时", taskId, task.nodeId);
    }, 5 * 60_000);
    pending.set(taskId, { timer });
    socket.send(message, (error) => {
      if (!error) return;
      clearTimeout(timer);
      pending.delete(taskId);
      void store.updateTask(taskId, "failed", { error: error.message });
      void store.addEvent("task.failed", "无法向 Daemon 发送任务", taskId, task.nodeId);
    });
  }

  await new Promise<void>((resolveListen, rejectListen) => {
    server.once("error", rejectListen);
    server.listen(port, host, () => {
      server.off("error", rejectListen);
      resolveListen();
    });
  });

  return {
    host,
    port: (server.address() as import("node:net").AddressInfo).port,
    protocol: options.tls ? "https" : "http",
    token,
    store,
    close: async () => {
      for (const socket of sockets.values()) socket.close();
      for (const reply of pending.values()) clearTimeout(reply.timer);
      pending.clear();
      await mcp.close();
      await dsh.close();
      await new Promise<void>((resolveClose, rejectClose) => {
        webSockets.close();
        server.close((error) => error ? rejectClose(error) : resolveClose());
      });
    },
  };
}
