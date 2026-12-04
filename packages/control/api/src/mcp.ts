import { randomUUID } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  type Tool,
} from "@modelcontextprotocol/sdk/types.js";
import { isReadOnlyTool } from "@dsh-ai-game-server/contracts-core";
import type { TaskOrchestrator } from "./orchestrator.js";
import type { ControlStore } from "./store.js";

interface McpSession {
  server: Server;
  transport: StreamableHTTPServerTransport;
}

export class DynamicMcpBridge {
  private readonly sessions = new Map<string, McpSession>();

  constructor(
    private readonly store: ControlStore,
    private readonly orchestrator: TaskOrchestrator,
  ) {}

  async handle(req: IncomingMessage, res: ServerResponse, body?: unknown): Promise<void> {
    const sessionId = req.headers["mcp-session-id"];
    let session = typeof sessionId === "string" ? this.sessions.get(sessionId) : undefined;
    if (typeof sessionId === "string" && !session) {
      res.writeHead(404).end("Unknown MCP session");
      return;
    }
    if (!session) {
      session = await this.createSession();
    }
    await session.transport.handleRequest(req, res, body);
  }

  async close(): Promise<void> {
    const sessions = [...this.sessions.values()];
    this.sessions.clear();
    await Promise.all(
      sessions.map(async (session) => {
        await session.transport.close().catch(() => {});
        await session.server.close().catch(() => {});
      }),
    );
  }

  private async createSession(): Promise<McpSession> {
    const server = new Server(
      { name: "dsh-ai-game-server", version: "0.1.0" },
      { capabilities: { tools: {} } },
    );

    server.setRequestHandler(ListToolsRequestSchema, async () => {
      const tools: Tool[] = [
        {
          name: "game_list_nodes",
          description: "列出所有已注册的游戏服务器节点、在线状态及各自支持的工具列表。",
          inputSchema: { type: "object", properties: {} },
        },
        {
          name: "game_get_task",
          description: "按 taskId 查询任务当前状态（如审批进度、执行结果或错误信息）。",
          inputSchema: {
            type: "object",
            properties: {
              taskId: { type: "string", description: "任务 ID" },
            },
            required: ["taskId"],
          },
        },
      ];

      for (const descriptor of this.orchestrator.listAllTools()) {
        const baseSchema = descriptor.inputJsonSchema;
        const baseProperties =
          typeof baseSchema.properties === "object" && baseSchema.properties !== null
            ? (baseSchema.properties as Record<string, unknown>)
            : {};
        const baseRequired = Array.isArray(baseSchema.required)
          ? (baseSchema.required as string[])
          : [];

        tools.push({
          name: descriptor.mcpName,
          description: `${descriptor.description}（风险级别：${descriptor.riskLevel}${descriptor.requiresApproval ? "，需人工审批" : "，自动执行"}）`,
          inputSchema: {
            type: "object",
            properties: {
              nodeId: { type: "string", description: "目标节点 ID（可先调用 game_list_nodes 获取）" },
              ...baseProperties,
            },
            required: ["nodeId", ...baseRequired.filter((field) => field !== "nodeId")],
          },
        });
      }

      return { tools };
    });

    server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const name = request.params.name;
      const args = (request.params.arguments ?? {}) as Record<string, unknown>;

      if (name === "game_list_nodes") {
        const nodes = this.store.listNodes().map((node) => ({
          id: node.id,
          name: node.name,
          platform: node.platform,
          online: node.online,
          lastSeenAt: node.lastSeenAt,
          tools: node.tools.map((t) => ({
            name: t.name,
            mcpName: t.mcpName,
            riskLevel: t.riskLevel,
            requiresApproval: t.requiresApproval,
          })),
        }));
        return this.asText({ nodes });
      }

      if (name === "game_get_task") {
        const taskId = typeof args.taskId === "string" ? args.taskId : "";
        const task = this.store.getTask(taskId);
        if (!task) {
          return this.asText({ error: `找不到任务 ${taskId}` }, true);
        }
        return this.asText({ task });
      }

      const nodeId = typeof args.nodeId === "string" ? args.nodeId : "";
      if (!nodeId) {
        return this.asText({ error: "缺少必填参数 nodeId，请先调用 game_list_nodes 获取节点 ID" }, true);
      }

      const descriptor = this.orchestrator.listAllTools().find((t) => t.mcpName === name || t.name === name);
      if (!descriptor) {
        return this.asText({ error: `未知工具：${name}` }, true);
      }

      const { nodeId: _ignored, ...toolInput } = args;
      try {
        const response = await this.orchestrator.submitTool(
          nodeId,
          descriptor.name,
          toolInput,
          "mcp",
          { waitForResult: isReadOnlyTool(descriptor) },
        );
        return this.asText(response, response.task.status === "failed" || response.task.status === "timed-out");
      } catch (error) {
        return this.asText({ error: error instanceof Error ? error.message : String(error) }, true);
      }
    });

    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: () => randomUUID(),
      onsessioninitialized: (id) => {
        this.sessions.set(id, { server, transport });
      },
    });
    transport.onclose = () => {
      if (transport.sessionId) this.sessions.delete(transport.sessionId);
    };

    await server.connect(transport);
    return { server, transport };
  }

  private asText(value: unknown, isError = false) {
    return {
      content: [{ type: "text" as const, text: JSON.stringify(value) }],
      ...(isError ? { isError: true } : {}),
    };
  }
}
