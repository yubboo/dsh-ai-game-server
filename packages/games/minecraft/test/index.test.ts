import { createHash } from "node:crypto";
import { EventEmitter } from "node:events";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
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

  it("lists implemented paper and vanilla cores alongside the planned 5-category catalog", () => {
    const runtime = new MinecraftRuntime(tmpdir());
    const cores = runtime.listCores(true);
    const categories = new Set(cores.map((c) => c.category));
    expect(categories).toEqual(new Set(["vanilla", "plugin", "modded", "hybrid", "proxy"]));
    expect(cores.find((c) => c.id === "paper")?.implemented).toBe(true);
    expect(cores.find((c) => c.id === "vanilla")?.implemented).toBe(true);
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

  it("creates a vanilla instance from Mojang metadata with metadata and server SHA-1 checks", async () => {
    const dir = await mkdtemp(join(tmpdir(), "dsh-mc-vanilla-test-"));
    try {
      const payload = Buffer.from("fake-vanilla-server-jar-bytes");
      const serverSha1 = createHash("sha1").update(payload).digest("hex");
      const metadataText = JSON.stringify({
        id: "1.21.4",
        type: "release",
        javaVersion: { component: "java-runtime-delta", majorVersion: 21 },
        downloads: {
          server: {
            sha1: serverSha1,
            size: payload.length,
            url: "https://piston-data.mojang.com/v1/objects/example/server.jar",
          },
        },
      });
      const metadataSha1 = createHash("sha1").update(metadataText).digest("hex");
      const manifestText = JSON.stringify({
        latest: { release: "1.21.4", snapshot: "25w01a" },
        versions: [
          {
            id: "1.21.4",
            type: "release",
            url: "https://piston-meta.mojang.com/v1/packages/example/1.21.4.json",
            sha1: metadataSha1,
          },
          {
            id: "25w01a",
            type: "snapshot",
            url: "https://piston-meta.mojang.com/v1/packages/example/25w01a.json",
            sha1: metadataSha1,
          },
        ],
      });
      const makeFetcher = (serverPayload: Buffer, manifestSha1 = metadataSha1) => async (input: string | URL) => {
        const url = String(input);
        if (url.endsWith("/version_manifest_v2.json")) {
          const manifest = JSON.parse(manifestText) as { versions: Array<{ sha1: string }> };
          manifest.versions[0]!.sha1 = manifestSha1;
          return new Response(JSON.stringify(manifest), { status: 200 });
        }
        if (url.endsWith("/1.21.4.json")) return new Response(metadataText, { status: 200 });
        if (url.endsWith("/server.jar")) {
          const responseBytes = new Uint8Array(serverPayload.length);
          responseBytes.set(serverPayload);
          return new Response(responseBytes, { status: 200 });
        }
        throw new Error(`Unexpected URL: ${url}`);
      };
      const runtime = new MinecraftRuntime(dir, {
        fetcher: makeFetcher(payload),
        spawnProcess: createFakeJavaSpawn('openjdk version "21.0.5"'),
      });

      expect((await runtime.listVersions("vanilla")).slice(0, 1)).toEqual(["1.21.4"]);
      await expect(runtime.getCore("vanilla").getRelease("25w01a")).rejects.toThrow("正式版");
      const created = await runtime.createInstance({
        instanceId: "vanilla-test",
        core: "vanilla",
        minecraftVersion: "1.21.4",
        port: 25565,
        minRamMb: 1024,
        maxRamMb: 2048,
        eulaAccepted: true,
      });

      expect(created.core).toBe("vanilla");
      expect(created.minimumJava).toBe(21);
      expect(await readFile(join(dir, "vanilla-test", "server.jar"))).toEqual(payload);
      expect(await readFile(join(dir, "vanilla-test", "eula.txt"), "utf8")).toContain("eula=true");

      const wrongPayload = Buffer.from(payload);
      wrongPayload[0] = wrongPayload[0]! ^ 1;
      const badRuntime = new MinecraftRuntime(dir, {
        fetcher: makeFetcher(wrongPayload),
        spawnProcess: createFakeJavaSpawn('openjdk version "21.0.5"'),
      });
      await expect(
        badRuntime.createInstance({
          instanceId: "vanilla-bad-hash",
          core: "vanilla",
          minecraftVersion: "1.21.4",
          port: 25566,
          minRamMb: 1024,
          maxRamMb: 2048,
          eulaAccepted: true,
        }),
      ).rejects.toThrow("SHA-1");

      const badMetadataRuntime = new MinecraftRuntime(dir, {
        fetcher: makeFetcher(payload, "0".repeat(40)),
      });
      await expect(badMetadataRuntime.getCore("vanilla").getRelease("1.21.4")).rejects.toThrow("元数据 SHA-1");
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("enforces sandbox allowlist, auto-backup on writeInstanceFile, and validates sendCommand", async () => {
    const dir = await mkdtemp(join(tmpdir(), "dsh-mc-write-test-"));
    try {
      const instDir = join(dir, "cfg-test");
      await mkdir(instDir, { recursive: true });
      await writeFile(
        join(instDir, "instance.json"),
        JSON.stringify({
          instanceId: "cfg-test",
          core: "paper",
          category: "plugin",
          minecraftVersion: "1.21.4",
          port: 25565,
          minRamMb: 1024,
          maxRamMb: 2048,
          eulaAccepted: true,
          state: "stopped",
          createdAt: new Date().toISOString(),
          minimumJava: 21,
          build: 1,
        }),
      );
      await writeFile(join(instDir, "server.properties"), "max-players=20\n", "utf8");

      const runtime = new MinecraftRuntime(dir);
      const written = await runtime.writeInstanceFile("cfg-test", "server.properties", "max-players=40\n");
      expect(written.relativePath).toBe("server.properties");
      expect(written.backupPath).toMatch(/^\.backups\/server\.properties\..+\.bak$/);
      expect(await readFile(join(instDir, "server.properties"), "utf8")).toBe("max-players=40\n");
      expect(await readFile(join(instDir, written.backupPath!), "utf8")).toBe("max-players=20\n");

      await expect(runtime.writeInstanceFile("cfg-test", "eula.txt", "eula=true\n")).rejects.toThrow("受保护文件");
      await expect(runtime.writeInstanceFile("cfg-test", "run.bat", "echo hi")).rejects.toThrow("不允许写入该类型文件");
      await expect(runtime.writeInstanceFile("cfg-test", "../escape.yml", "a: 1")).rejects.toThrow("越出实例沙箱范围");

      await expect(runtime.sendCommand("cfg-test", "list\nstop")).rejects.toThrow("单行文本");
      await expect(runtime.sendCommand("cfg-test", "list")).rejects.toThrow("未运行");
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
