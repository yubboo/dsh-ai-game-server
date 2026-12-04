import { randomBytes, timingSafeEqual } from "node:crypto";
import { createServer as createHttpServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { createServer as createHttpsServer } from "node:https";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { extname, join, resolve, sep } from "node:path";
import { WebSocketServer } from "ws";
import { z } from "zod";
import { ToolNameSchema } from "@dsh-ai-game-server/contracts-core";
import { DaemonHub } from "./daemon-hub.js";
import { ControlEventBus } from "./event-bus.js";
import { DynamicMcpBridge } from "./mcp.js";
import { HttpStatusError, TaskOrchestrator } from "./orchestrator.js";
import { SqliteControlStore } from "./store.js";

export interface ControlCenterOptions {
  dataDir: string;
  host?: string;
  port?: number;
  token?: string;
  tls?: { key: string; cert: string };
  mcpPublicUrl?: string;
  webRoot?: string;
}

function isLocalHost(host: string): boolean {
  return host === "localhost" || host === "127.0.0.1" || host === "::1";
}

function authorized(request: IncomingMessage, expected: string, allowQueryToken = false): boolean {
  const header = request.headers.authorization;
  let suppliedText: string | undefined;
  if (header?.startsWith("Bearer ")) {
    suppliedText = header.slice(7);
  } else if (allowQueryToken && request.url) {
    const url = new URL(request.url, "http://localhost");
    suppliedText = url.searchParams.get("token") ?? undefined;
  }
  if (!suppliedText) return false;
  const supplied = Buffer.from(suppliedText);
  const actual = Buffer.from(expected);
  return supplied.length === actual.length && timingSafeEqual(supplied, actual);
}

async function readBody(request: IncomingMessage, limit = 1_000_000): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    const part = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += part.length;
    if (size > limit) throw new HttpStatusError(413, "请求体过大");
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

async function getOrCreateToken(dataDir: string, provided?: string): Promise<string> {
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

function buildDshPatchSnippet(mcpUrl: string, token: string): string {
  const quote = (value: string) => JSON.stringify(value);
  return [
    "# 挂载到官方 DSH（本机 / 1Panel / 宝塔）Profile 的 cordis.patch.yml",
    "- insert:",
    "    - id: dsh-ai-game-server-mcp",
    "      name: '@deepseek-ai/dsh-mcp-client'",
    "      config:",
    "        serverName: dsh_ai_game_server",
    "        transport: streamable-http",
    `        url: ${quote(mcpUrl)}`,
    "        headers:",
    `          Authorization: ${quote("Bearer " + token)}`,
    "        failOnStartupError: false",
    "        startupTimeoutMs: 15000",
    "        toolCallTimeoutMs: 300000",
    "        reconnect:",
    "          enabled: true",
    "          initialDelayMs: 500",
    "          maxDelayMs: 30000",
    "          maxAttempts: 10",
    "",
  ].join("\n");
}

export async function startControlCenter(options: ControlCenterOptions) {
  const host = options.host ?? "127.0.0.1";
  const requestedPort = options.port ?? 24310;
  if (!options.tls && !isLocalHost(host)) {
    throw new Error("非本机监听必须配置 TLS 证书与密钥");
  }

  await mkdir(options.dataDir, { recursive: true });
  const token = await getOrCreateToken(options.dataDir, options.token);

  const store = new SqliteControlStore(options.dataDir);
  store.init();

  const bus = new ControlEventBus();
  const hub = new DaemonHub(store, bus);
  const orchestrator = new TaskOrchestrator(store, hub, bus);
  const mcp = new DynamicMcpBridge(store, orchestrator);
  const sseClients = new Set<ServerResponse>();

  let actualPort = requestedPort;
  const protocol = options.tls ? "https" : "http";

  const handleRequest = async (request: IncomingMessage, response: ServerResponse): Promise<void> => {
    const url = new URL(request.url ?? "/", "http://localhost");
    try {
      if (request.method === "GET" && url.pathname === "/api/health") {
        reply(response, 200, { ok: true });
        return;
      }
      if (request.method === "GET" && url.pathname === "/api/bootstrap") {
        reply(response, 200, { authenticationRequired: true, storage: "sqlite" });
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
          if (url.pathname === "/") {
            reply(response, 503, { error: "管理界面尚未构建，开发模式请访问 Vite 端口" });
          } else {
            reply(response, 404, { error: "找不到静态文件" });
          }
        }
        return;
      }

      const isSse = request.method === "GET" && url.pathname === "/api/events/stream";
      if (!authorized(request, token, isSse)) {
        reply(response, 401, { error: "需要有效的项目访问令牌" });
        return;
      }

      if (url.pathname === "/mcp") {
        const body = request.method === "POST" ? await readBody(request) : undefined;
        await mcp.handle(request, response, body);
        return;
      }

      if (isSse) {
        response.writeHead(200, {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache",
          Connection: "keep-alive",
        });
        response.write(": connected\n\n");
        sseClients.add(response);
        const unsubscribe = bus.subscribe((payload) => {
          response.write(`event: ${payload.type}\ndata: ${JSON.stringify(payload.data)}\n\n`);
        });
        const keepAlive = setInterval(() => {
          response.write(": ping\n\n");
        }, 25_000);
        request.on("close", () => {
          clearInterval(keepAlive);
          unsubscribe();
          sseClients.delete(response);
        });
        return;
      }

      if (request.method === "GET" && url.pathname === "/api/nodes") {
        reply(response, 200, { nodes: store.listNodes() });
        return;
      }
      if (request.method === "GET" && url.pathname === "/api/tools") {
        reply(response, 200, { tools: orchestrator.listAllTools() });
        return;
      }
      if (request.method === "GET" && url.pathname === "/api/tasks") {
        reply(response, 200, { tasks: store.listTasks() });
        return;
      }
      const taskGetMatch = url.pathname.match(/^\/api\/tasks\/([a-f0-9-]+)$/);
      if (request.method === "GET" && taskGetMatch) {
        const task = store.getTask(taskGetMatch[1]!);
        if (!task) { reply(response, 404, { error: "找不到任务" }); return; }
        reply(response, 200, { task });
        return;
      }
      if (request.method === "GET" && url.pathname === "/api/events") {
        reply(response, 200, { events: store.listEvents() });
        return;
      }
      if (request.method === "GET" && url.pathname === "/api/logs") {
        const instanceId = url.searchParams.get("instanceId") ?? undefined;
        const limit = Number(url.searchParams.get("limit") ?? 200);
        reply(response, 200, { logs: bus.listLogs(Number.isFinite(limit) ? limit : 200, instanceId) });
        return;
      }
      if (request.method === "GET" && url.pathname === "/api/mcp/config") {
        const mcpUrl = options.mcpPublicUrl ?? `${protocol}://${host}:${actualPort}/mcp`;
        reply(response, 200, {
          mcpUrl,
          transport: "streamable-http",
          authHeader: `Bearer ${token}`,
          dshPatchYaml: buildDshPatchSnippet(mcpUrl, token),
        });
        return;
      }

      if (request.method === "POST" && url.pathname === "/api/tools/execute") {
        const body = z
          .object({
            nodeId: z.string().min(1),
            toolName: ToolNameSchema,
            input: z.unknown().default({}),
            waitForResult: z.boolean().optional(),
          })
          .parse(await readBody(request));
        const result = await orchestrator.submitTool(
          body.nodeId,
          body.toolName,
          body.input,
          "manual",
          body.waitForResult !== undefined ? { waitForResult: body.waitForResult } : undefined,
        );
        reply(response, result.approvalRequired ? 202 : 200, result);
        return;
      }

      const taskAction = url.pathname.match(/^\/api\/tasks\/([a-f0-9-]+)\/(approve|reject|cancel)$/);
      if (request.method === "POST" && taskAction) {
        const taskId = taskAction[1]!;
        const action = taskAction[2]!;
        if (action === "approve") {
          const task = orchestrator.approveTask(taskId);
          reply(response, 202, { task });
          return;
        }
        if (action === "reject") {
          const task = orchestrator.rejectTask(taskId);
          reply(response, 200, { task });
          return;
        }
        const task = orchestrator.cancelTask(taskId);
        reply(response, 200, { task });
        return;
      }

      reply(response, 404, { error: "找不到接口" });
    } catch (error) {
      const status =
        error instanceof HttpStatusError
          ? error.statusCode
          : error instanceof z.ZodError
            ? 400
            : errorText(error) === "Unknown MCP session"
              ? 404
              : 500;
      if (!response.headersSent) reply(response, status, { error: errorText(error) });
      else response.end();
    }
  };

  const server: Server = options.tls
    ? createHttpsServer(options.tls, (req, res) => { void handleRequest(req, res); })
    : createHttpServer((req, res) => { void handleRequest(req, res); });

  const webSockets = new WebSocketServer({ noServer: true });
  server.on("upgrade", (request, socket, head) => {
    const url = new URL(request.url ?? "/", "http://localhost");
    if (url.pathname !== "/daemon" || !authorized(request, token)) {
      socket.write("HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n");
      socket.destroy();
      return;
    }
    webSockets.handleUpgrade(request, socket, head, (ws) => {
      hub.attachSocket(ws);
    });
  });

  await new Promise<void>((resolveListen, rejectListen) => {
    server.once("error", rejectListen);
    server.listen(requestedPort, host, () => {
      server.off("error", rejectListen);
      resolveListen();
    });
  });

  actualPort = (server.address() as import("node:net").AddressInfo).port;

  return {
    host,
    port: actualPort,
    protocol,
    token,
    store,
    orchestrator,
    close: async () => {
      for (const client of sseClients) {
        client.end();
      }
      sseClients.clear();
      hub.close();
      await mcp.close();
      await new Promise<void>((resolveClose, rejectClose) => {
        webSockets.close();
        server.close((error) => (error ? rejectClose(error) : resolveClose()));
      });
      store.close();
    },
  };
}
