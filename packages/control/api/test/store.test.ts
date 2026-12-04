import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SqliteControlStore } from "../src/store.js";

describe("SqliteControlStore", () => {
  it("persists nodes/tasks/events across restarts and recovers stale running tasks", async () => {
    const dir = await mkdtemp(join(tmpdir(), "dsh-store-test-"));
    try {
      const store1 = new SqliteControlStore(dir);
      store1.init();
      store1.upsertNode({
        id: "node-1",
        name: "local-win",
        platform: "win32",
        version: "0.1.0",
        registeredAt: new Date().toISOString(),
        lastSeenAt: new Date().toISOString(),
        online: true,
        tools: [],
      });
      const runningTask = store1.createTask({
        nodeId: "node-1",
        toolName: "minecraft.cores.list",
        input: {},
        source: "manual",
        status: "running",
        riskLevel: "read",
        requiresApproval: false,
      });
      store1.addEvent("test.event", "hello sqlite", runningTask.id, "node-1");
      store1.close();

      // Reopen simulating control-center restart
      const store2 = new SqliteControlStore(dir);
      store2.init();
      expect(store2.getNode("node-1")?.online).toBe(false);
      const recovered = store2.getTask(runningTask.id);
      expect(recovered?.status).toBe("failed");
      expect(recovered?.error).toContain("重启");
      expect(store2.listEvents().length).toBeGreaterThanOrEqual(2);
      store2.close();
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
