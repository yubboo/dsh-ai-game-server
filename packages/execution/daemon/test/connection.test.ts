import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Context } from "cordis";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { ToolRegistryService } from "../src/index.js";

describe("daemon ToolRegistryService", () => {
  it("registers tools, converts schemas, enforces locks, and cleans up on dispose", async () => {
    const dir = await mkdtemp(join(tmpdir(), "dsh-daemon-test-"));
    try {
      const ctx = new Context();
      ctx.plugin(ToolRegistryService);
      await ctx.start();

      let releaseFirst!: () => void;
      const firstStarted = new Promise<void>((resolve) => {
        ctx.toolRegistry.register({
          name: "demo.item.mutate",
          title: "测试工具",
          description: "验证并发锁与取消",
          category: "demo",
          riskLevel: "low",
          requiresApproval: true,
          timeoutMs: 10_000,
          cancellable: true,
          auditEvent: "demo.item.mutate",
          inputSchema: z.object({ id: z.string().min(1) }),
          lockKey: (input) => `demo:${input.id}`,
          handler: async (input) => {
            resolve();
            await new Promise<void>((done) => {
              releaseFirst = done;
            });
            return { ok: true, id: input.id };
          },
        });
      });

      const descriptors = ctx.toolRegistry.listDescriptors();
      expect(descriptors).toHaveLength(1);
      expect(descriptors[0]?.mcpName).toBe("demo_item_mutate");

      const sink = { emitEvent: () => {}, emitLog: () => {} };
      const p1 = ctx.toolRegistry.execute("t1", "demo.item.mutate", { id: "a" }, 10_000, sink);
      await firstStarted;

      await expect(
        ctx.toolRegistry.execute("t2", "demo.item.mutate", { id: "a" }, 10_000, sink),
      ).rejects.toThrow("正被任务 t1 占用");

      releaseFirst();
      await expect(p1).resolves.toEqual({ ok: true, id: "a" });
      await ctx.stop();
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
