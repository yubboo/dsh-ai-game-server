import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";
import type { ToolName, ToolResponse } from "@ai-game-server/contracts-core";

export type ToolSubmitter = (nodeId: string, toolName: ToolName, input: unknown, source: "dsh") => Promise<ToolResponse>;
export type NodeLister = () => unknown;

interface McpSession {
  server: McpServer;
  transport: StreamableHTTPServerTransport;
}

export class GameMcpEndpoint {
  private readonly sessions = new Map<string, McpSession>();

  constructor(private readonly submit: ToolSubmitter, private readonly listNodes: NodeLister) {}

  async handle(req: import("node:http").IncomingMessage, res: import("node:http").ServerResponse, body?: unknown): Promise<void> {
    const sessionId = req.headers["mcp-session-id"];
    let session = typeof sessionId === "string" ? this.sessions.get(sessionId) : undefined;
    if (typeof sessionId === "string" && !session) {
      res.writeHead(404).end("Unknown MCP session");
      return;
    }
    if (!session) session = this.createSession();
    await session.transport.handleRequest(req, res, body);
  }

  async close(): Promise<void> {
    const sessions = [...this.sessions.values()];
    this.sessions.clear();
    await Promise.all(sessions.map(async (session) => {
      await session.transport.close().catch(() => {});
      await session.server.close().catch(() => {});
    }));
  }

  private createSession(): McpSession {
    const server = new McpServer({ name: "ai-game-server", version: "0.1.0" });
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: () => crypto.randomUUID(),
      onsessioninitialized: (id) => { this.sessions.set(id, { server, transport }); },
    });
    const session = { server, transport };
    transport.onclose = () => {
      if (transport.sessionId) this.sessions.delete(transport.sessionId);
    };

    server.registerTool("game_list_nodes", {
      description: "列出已注册的游戏服务器节点及在线状态。",
      inputSchema: {},
    }, async () => this.text(await this.listNodes()));

    server.registerTool("paper_list_versions", {
      description: "列出 Paper 可用的 Minecraft 版本。",
      inputSchema: { nodeId: z.string().min(1) },
    }, async ({ nodeId }) => this.invoke(nodeId, "paper.versions.list", {}));

    server.registerTool("paper_list_instances", {
      description: "列出指定节点上的 Paper 实例。",
      inputSchema: { nodeId: z.string().min(1) },
    }, async ({ nodeId }) => this.invoke(nodeId, "paper.instances.list", {}));

    server.registerTool("paper_check_environment", {
      description: "检查指定节点的 Java 是否满足 Minecraft 版本要求。",
      inputSchema: { nodeId: z.string().min(1), minecraftVersion: z.string().min(1) },
    }, async ({ nodeId, minecraftVersion }) => this.invoke(nodeId, "paper.environment.check", { minecraftVersion }));

    server.registerTool("paper_create_instance", {
      description: "创建 Paper 实例。必须设置 eulaAccepted=true；创建任务需要用户在控制中心批准。",
      inputSchema: {
        nodeId: z.string().min(1),
        instanceId: z.string().min(1).max(48),
        minecraftVersion: z.string().min(1),
        port: z.number().int().min(1024).max(65535),
        minRamMb: z.number().int().min(512),
        maxRamMb: z.number().int().min(1024),
        eulaAccepted: z.literal(true),
      },
    }, async ({ nodeId, ...input }) => this.invoke(nodeId, "paper.instance.create", input));

    server.registerTool("paper_start_instance", {
      description: "启动 Paper 实例。此操作需要用户在控制中心批准。",
      inputSchema: { nodeId: z.string().min(1), instanceId: z.string().min(1) },
    }, async ({ nodeId, instanceId }) => this.invoke(nodeId, "paper.instance.start", { instanceId }));

    server.registerTool("paper_check_health", {
      description: "检查 Paper 进程和监听端口的健康状态。",
      inputSchema: { nodeId: z.string().min(1), instanceId: z.string().min(1) },
    }, async ({ nodeId, instanceId }) => this.invoke(nodeId, "paper.instance.health", { instanceId }));

    server.registerTool("paper_stop_instance", {
      description: "停止 Paper 实例。此操作需要用户在控制中心批准。",
      inputSchema: { nodeId: z.string().min(1), instanceId: z.string().min(1) },
    }, async ({ nodeId, instanceId }) => this.invoke(nodeId, "paper.instance.stop", { instanceId }));

    return session;
  }

  private async invoke(nodeId: string, toolName: ToolName, input: unknown) {
    return this.text(await this.submit(nodeId, toolName, input, "dsh"));
  }

  private text(value: unknown) {
    return { content: [{ type: "text" as const, text: JSON.stringify(value) }] };
  }
}
