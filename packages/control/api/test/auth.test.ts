import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import WebSocket from "ws";
import { toMcpToolName } from "@dsh-ai-game-server/contracts-core";
import { startControlCenter } from "../src/server.js";

describe("control-center auth, dynamic tools, and read/write orchestration", () => {
  it("rejects unauthorized API requests and executes read-only tools synchronously", async () => {
    const dir = await mkdtemp(join(tmpdir(), "dsh-ctrl-test-"));
    const center = await startControlCenter({ dataDir: dir, port: 0, token: "secret-token" });
    const base = `http://127.0.0.1:${center.port}`;

    try {
      const unauth = await fetch(`${base}/api/nodes`);
      expect(unauth.status).toBe(401);

      // Connect a mock Daemon registering 1 read tool and 1 mutating tool
      const ws = new WebSocket(`ws://127.0.0.1:${center.port}/daemon`, {
        headers: { Authorization: "Bearer secret-token" },
      });

      const registered = new Promise<void>((resolve) => {
        ws.on("open", () => {
          ws.send(
            JSON.stringify({
              type: "register",
              nodeId: "node-alpha",
              name: "alpha",
              platform: "win32",
              version: "0.1.0",
              tools: [
                {
                  name: "minecraft.cores.list",
                  mcpName: toMcpToolName("minecraft.cores.list"),
                  title: "列出核心",
                  description: "列出支持的核心",
                  category: "minecraft",
                  riskLevel: "read",
                  requiresApproval: false,
                  timeoutMs: 10_000,
                  cancellable: false,
                  auditEvent: "minecraft.cores.list",
                  inputJsonSchema: { type: "object", properties: {} },
                },
                {
                  name: "minecraft.instance.start",
                  mcpName: toMcpToolName("minecraft.instance.start"),
                  title: "启动实例",
                  description: "启动实例",
                  category: "minecraft",
                  riskLevel: "medium",
                  requiresApproval: true,
                  timeoutMs: 30_000,
                  cancellable: true,
                  auditEvent: "minecraft.instance.start",
                  inputJsonSchema: { type: "object", properties: { instanceId: { type: "string" } }, required: ["instanceId"] },
                },
              ],
            }),
          );
        });
        ws.on("message", (raw) => {
          const msg = JSON.parse(raw.toString("utf8")) as { type: string; taskId?: string };
          if (msg.type === "registered") resolve();
          if (msg.type === "execute" && msg.taskId) {
            ws.send(JSON.stringify({ type: "result", taskId: msg.taskId, ok: true, result: [{ id: "paper" }] }));
          }
        });
      });

      await registered;

      // Read-only tool returns completed result synchronously
      const readRes = await fetch(`${base}/api/tools/execute`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer secret-token" },
        body: JSON.stringify({ nodeId: "node-alpha", toolName: "minecraft.cores.list", input: {} }),
      });
      expect(readRes.status).toBe(200);
      const readBody = (await readRes.json()) as { approvalRequired: boolean; task: { status: string; result: unknown } };
      expect(readBody.approvalRequired).toBe(false);
      expect(readBody.task.status).toBe("succeeded");
      expect(readBody.task.result).toEqual([{ id: "paper" }]);

      // Mutating tool pauses for approval and can be rejected
      const writeRes = await fetch(`${base}/api/tools/execute`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer secret-token" },
        body: JSON.stringify({ nodeId: "node-alpha", toolName: "minecraft.instance.start", input: { instanceId: "s1" } }),
      });
      expect(writeRes.status).toBe(202);
      const writeBody = (await writeRes.json()) as { approvalRequired: boolean; task: { id: string; status: string } };
      expect(writeBody.approvalRequired).toBe(true);
      expect(writeBody.task.status).toBe("pending-approval");

      const rejectRes = await fetch(`${base}/api/tasks/${writeBody.task.id}/reject`, {
        method: "POST",
        headers: { Authorization: "Bearer secret-token" },
      });
      expect(rejectRes.status).toBe(200);
      const rejectBody = (await rejectRes.json()) as { task: { status: string } };
      expect(rejectBody.task.status).toBe("rejected");

      // MCP config endpoint exposes safe patch snippet
      const mcpCfg = await fetch(`${base}/api/mcp/config`, {
        headers: { Authorization: "Bearer secret-token" },
      });
      expect(mcpCfg.status).toBe(200);
      const cfgBody = (await mcpCfg.json()) as { dshPatchYaml: string };
      expect(cfgBody.dshPatchYaml).toContain("dsh-ai-game-server-mcp");

      ws.close();
    } finally {
      await center.close();
      await rm(dir, { recursive: true, force: true });
    }
  });
});
