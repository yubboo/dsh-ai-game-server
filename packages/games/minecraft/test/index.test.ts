import { createHash } from "node:crypto";
import { EventEmitter } from "node:events";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PassThrough } from "node:stream";
import { describe, expect, it } from "vitest";
import { isSafeInstanceId, MinecraftRuntime, parseJavaMajor } from "../src/index.js";

function createFakeJavaSpawn(versionText: string) {
  return (() => {
    const child = new EventEmitter() as EventEmitter & {
      stdout: PassThrough;
      stderr: PassThrough;
      kill: () => boolean;
    };
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    child.kill = () => true;
    queueMicrotask(() => {
      child.stderr.end(versionText);
      child.emit("exit", 0);
    });
    return child;
  }) as never;
}

describe("minecraft runtime", () => {
  it("parses Java versions and validates safe instance ids", () => {
    expect(parseJavaMajor('openjdk version "21.0.5" 2024-10-15')).toBe(21);
    expect(parseJavaMajor('java version "1.8.0_401"')).toBe(8);
    expect(isSafeInstanceId("survival-1")).toBe(true);
    expect(isSafeInstanceId("../escape")).toBe(false);
  });

  it("lists implemented paper core alongside planned 5-category catalog", () => {
    const runtime = new MinecraftRuntime(tmpdir());
    const cores = runtime.listCores(true);
    const categories = new Set(cores.map((c) => c.category));
    expect(categories).toEqual(new Set(["vanilla", "plugin", "modded", "hybrid", "proxy"]));
    expect(cores.find((c) => c.id === "paper")?.implemented).toBe(true);
    expect(cores.find((c) => c.id === "fabric")?.implemented).toBe(false);
  });

  it("verifies streaming SHA-256 on paper creation and rejects mismatch", async () => {
    const dir = await mkdtemp(join(tmpdir(), "dsh-mc-test-"));
    try {
      const payload = Buffer.from("fake-paper-jar-bytes");
      const sha256 = createHash("sha256").update(payload).digest("hex");

      const makeFetcher = (expectedSha: string) => async (url: string | URL) => {
        const text = String(url);
        if (text.endsWith("/versions/1.21.4")) {
          return new Response(JSON.stringify({ version: { id: "1.21.4", java: { version: { minimum: 21 } } } }), { status: 200 });
        }
        if (text.endsWith("/builds")) {
          return new Response(
            JSON.stringify([
              {
                id: 99,
                channel: "STABLE",
                downloads: {
                  "server:default": {
                    name: "paper-1.21.4-99.jar",
                    url: "https://example.invalid/paper.jar",
                    checksums: { sha256: expectedSha },
                  },
                },
              },
            ]),
            { status: 200 },
          );
        }
        return new Response(payload, { status: 200 });
      };

      const badRuntime = new MinecraftRuntime(dir, {
        fetcher: makeFetcher("0".repeat(64)),
        spawnProcess: createFakeJavaSpawn('openjdk version "21.0.5"'),
      });

      await expect(
        badRuntime.createInstance({
          instanceId: "bad-hash",
          core: "paper",
          minecraftVersion: "1.21.4",
          port: 25565,
          minRamMb: 1024,
          maxRamMb: 2048,
          eulaAccepted: true,
        }),
      ).rejects.toThrow("SHA-256");

      const goodRuntime = new MinecraftRuntime(dir, {
        fetcher: makeFetcher(sha256),
        spawnProcess: createFakeJavaSpawn('openjdk version "21.0.5"'),
      });

      const created = await goodRuntime.createInstance({
        instanceId: "good-paper",
        core: "paper",
        minecraftVersion: "1.21.4",
        port: 25565,
        minRamMb: 1024,
        maxRamMb: 2048,
        eulaAccepted: true,
      });

      expect(created.core).toBe("paper");
      expect(created.category).toBe("plugin");
      expect(await readFile(join(dir, "good-paper", "eula.txt"), "utf8")).toContain("eula=true");

      // Sandbox file read allows inside instance, blocks traversal
      const props = await goodRuntime.readInstanceFile("good-paper", "server.properties");
      expect(props.content).toContain("server-port=25565");
      await expect(goodRuntime.readInstanceFile("good-paper", "../secret.txt")).rejects.toThrow("越出实例沙箱范围");
      await writeFile(join(dir, "good-paper", "test.log"), "hello");
      const readLog = await goodRuntime.readInstanceFile("good-paper", "test.log");
      expect(readLog.content).toBe("hello");
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
