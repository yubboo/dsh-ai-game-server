import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { ControlStore } from "../src/store.js";

let current: string | undefined;

afterEach(async () => {
  if (current) await rm(current, { recursive: true, force: true });
  current = undefined;
});

describe("control store", () => {
  it("persists tasks and events across reloads", async () => {
    current = await mkdtemp(join(tmpdir(), "ai-game-store-"));
    const store = new ControlStore(current);
    await store.load();
    const task = await store.createTask("node-1", "paper.environment.check", { minecraftVersion: "26.3" }, "manual", "queued");
    await store.addEvent("task.created", "检查环境", task.id, "node-1");

    const reloaded = new ControlStore(current);
    await reloaded.load();
    expect(reloaded.getTask(task.id)?.status).toBe("queued");
    expect(reloaded.listEvents()[0]?.taskId).toBe(task.id);
    expect(JSON.parse(await readFile(join(current, "control-state.json"), "utf8")).tasks).toHaveLength(1);
  });
});
