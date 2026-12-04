import { createHash } from "node:crypto";
import { spawn as nodeSpawn, type ChildProcess } from "node:child_process";
import { createWriteStream } from "node:fs";
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { createConnection } from "node:net";
import { join, resolve, sep } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ToolInput } from "@ai-game-server/contracts-core";

const API_ROOT = "https://fill.papermc.io/v3/projects/paper";
const USER_AGENT = "ai-game-server/0.1.0 (PaperMC Fill v3 client)";
const STARTUP_LOG_TIMEOUT_MS = 180_000;

interface PaperVersionDocument {
  version: {
    id: string;
    java: { version: { minimum: number } };
    support?: { status?: string; end?: string };
  };
}

interface PaperBuild {
  id: number;
  channel: string;
  downloads?: {
    "server:default"?: {
      name: string;
      url: string;
      checksums: { sha256: string };
    };
  };
}

export interface PaperRelease {
  minecraftVersion: string;
  minimumJava: number;
  build: number;
  channel: string;
  fileName: string;
  url: string;
  sha256: string;
  supportStatus?: string;
}

export interface PaperEnvironment {
  javaAvailable: boolean;
  javaMajor: number | null;
  javaVersionText: string;
  requiredJava: number;
  compatible: boolean;
}

export interface PaperInstance {
  instanceId: string;
  minecraftVersion: string;
  port: number;
  minRamMb: number;
  maxRamMb: number;
  eulaAccepted: true;
  state: "created" | "running" | "stopped" | "failed";
  createdAt: string;
  minimumJava: number;
  build: number;
}

export interface PaperHealth {
  instanceId: string;
  processRunning: boolean;
  tcpReachable: boolean;
  state: "created" | "running" | "stopped" | "failed" | "unknown";
  pid?: number;
  message: string;
}

type Fetcher = (input: string | URL, init?: RequestInit) => Promise<Response>;
type SpawnProcess = typeof nodeSpawn;

export interface PaperAdapterOptions {
  fetcher?: Fetcher;
  spawnProcess?: SpawnProcess;
  readyTimeoutMs?: number;
  onLog?: (instanceId: string, line: string) => void;
}

export function parseJavaMajor(text: string): number | null {
  const match = text.match(/(?:openjdk|java) version "([^"]+)"|(?:openjdk|java) ([0-9][^s]*)/i);
  const version = match?.[1] ?? match?.[2];
  if (!version) return null;
  const legacy = version.match(/^1\.(\d+)/);
  if (legacy) return Number(legacy[1]);
  const major = version.match(/^(\d+)/);
  return major ? Number(major[1]) : null;
}

export function isSafeInstanceId(value: string): boolean {
  return /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,47}$/.test(value);
}

export class PaperAdapter {
  private readonly fetcher: Fetcher;
  private readonly spawnProcess: SpawnProcess;
  private readonly readyTimeoutMs: number;
  private readonly onLog: (instanceId: string, line: string) => void;
  private readonly children = new Map<string, ChildProcess>();

  constructor(private readonly instancesRoot: string, options: PaperAdapterOptions = {}) {
    this.fetcher = options.fetcher ?? fetch;
    this.spawnProcess = options.spawnProcess ?? nodeSpawn;
    this.readyTimeoutMs = options.readyTimeoutMs ?? STARTUP_LOG_TIMEOUT_MS;
    this.onLog = options.onLog ?? (() => {});
  }

  async listVersions(): Promise<string[]> {
    const document = await this.requestJson<{ versions?: Record<string, string[]> }>(API_ROOT);
    return Object.values(document.versions ?? {}).flat();
  }

  async getRelease(minecraftVersion: string): Promise<PaperRelease> {
    const versionPath = encodeURIComponent(minecraftVersion);
    const versionDoc = await this.requestJson<PaperVersionDocument>(API_ROOT + "/versions/" + versionPath);
    if (versionDoc.version?.id !== minecraftVersion) {
      throw new Error("PaperMC 没有返回所请求的版本");
    }
    const minimumJava = versionDoc.version.java?.version?.minimum;
    if (!Number.isInteger(minimumJava)) throw new Error("PaperMC 没有返回 Java 最低版本信息");

    const builds = await this.requestJson<PaperBuild[]>(API_ROOT + "/versions/" + versionPath + "/builds");
    const stable = builds.find((build) => build.channel === "STABLE" && build.downloads?.["server:default"]);
    const download = stable?.downloads?.["server:default"];
    if (!stable || !download || !/^[a-f0-9]{64}$/i.test(download.checksums?.sha256 ?? "")) {
      throw new Error("这个 Paper 版本目前没有可用的 STABLE 服务端构建");
    }
    return {
      minecraftVersion,
      minimumJava,
      build: stable.id,
      channel: stable.channel,
      fileName: download.name,
      url: download.url,
      sha256: download.checksums.sha256.toLowerCase(),
      ...(versionDoc.version.support?.status ? { supportStatus: versionDoc.version.support.status } : {}),
    };
  }

  async checkEnvironment(minecraftVersion: string): Promise<PaperEnvironment> {
    const release = await this.getRelease(minecraftVersion);
    const java = await this.readJavaVersion();
    const javaMajor = parseJavaMajor(java.text);
    return {
      javaAvailable: java.code === 0 && javaMajor !== null,
      javaMajor,
      javaVersionText: java.text.trim(),
      requiredJava: release.minimumJava,
      compatible: java.code === 0 && javaMajor !== null && javaMajor >= release.minimumJava,
    };
  }

  async createInstance(input: ToolInput<"paper.instance.create">): Promise<PaperInstance> {
    if (input.eulaAccepted !== true) throw new Error("创建实例前必须由用户明确确认 Minecraft EULA");
    if (!isSafeInstanceId(input.instanceId)) throw new Error("实例 ID 格式无效");

    const release = await this.getRelease(input.minecraftVersion);
    const environment = await this.checkEnvironment(input.minecraftVersion);
    if (!environment.compatible) {
      throw new Error(environment.javaAvailable
        ? "当前 Java " + environment.javaMajor + " 低于 Paper 要求的 Java " + release.minimumJava
        : "未找到可用的 Java，请先安装 Java " + release.minimumJava + " 或更新版本");
    }
    if (input.maxRamMb < input.minRamMb) throw new Error("最大内存不能低于最小内存");

    const root = resolve(this.instancesRoot);
    const directory = resolve(root, input.instanceId);
    if (!directory.startsWith(root + sep)) throw new Error("实例目录超出允许范围");
    await mkdir(root, { recursive: true });
    await mkdir(directory);
    const temporaryJar = join(directory, "paper.jar.part");
    try {
      const response = await this.fetcher(release.url, { headers: { "User-Agent": USER_AGENT } });
      if (!response.ok || !response.body) throw new Error("Paper 服务端下载失败，HTTP " + response.status);
      await pipeline(Readable.fromWeb(response.body as import("node:stream/web").ReadableStream), createWriteStream(temporaryJar, { flags: "wx" }));
      const digest = createHash("sha256").update(await readFile(temporaryJar)).digest("hex");
      if (digest !== release.sha256) throw new Error("Paper 下载文件 SHA-256 校验失败");
      const jarPath = join(directory, "paper.jar");
      await writeFile(jarPath, await readFile(temporaryJar), { flag: "wx" });
      await rm(temporaryJar, { force: true });
      const instance: PaperInstance = {
        instanceId: input.instanceId,
        minecraftVersion: input.minecraftVersion,
        port: input.port,
        minRamMb: input.minRamMb,
        maxRamMb: input.maxRamMb,
        eulaAccepted: true,
        state: "created",
        createdAt: new Date().toISOString(),
        minimumJava: release.minimumJava,
        build: release.build,
      };
      await writeFile(join(directory, "eula.txt"), "# User-confirmed Minecraft EULA\neula=true\n", { flag: "wx" });
      await writeFile(join(directory, "server.properties"), "server-port=" + input.port + "\n", { flag: "wx" });
      await writeFile(join(directory, "instance.json"), JSON.stringify(instance, null, 2), { flag: "wx" });
      return instance;
    } catch (error) {
      await rm(directory, { recursive: true, force: true });
      throw error;
    }
  }

  async listInstances(): Promise<PaperInstance[]> {
    await mkdir(this.instancesRoot, { recursive: true });
    const result: PaperInstance[] = [];
    for (const entry of await readdir(this.instancesRoot, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      try {
        const record = JSON.parse(await readFile(join(this.instancesRoot, entry.name, "instance.json"), "utf8")) as PaperInstance;
        if (record.instanceId === entry.name) {
          const child = this.children.get(record.instanceId);
          result.push({ ...record, state: child && child.exitCode === null ? "running" : record.state });
        }
      } catch {
        // Ignore folders that are not complete AI Game Server instances.
      }
    }
    return result;
  }

  async startInstance(instanceId: string): Promise<PaperHealth> {
    const instance = await this.readInstance(instanceId);
    if (instance.eulaAccepted !== true) throw new Error("实例没有已确认的 EULA 记录");
    const current = this.children.get(instanceId);
    if (current && current.exitCode === null) throw new Error("实例已经在运行");

    const environment = await this.readJavaVersion();
    const javaMajor = parseJavaMajor(environment.text);
    if (environment.code !== 0 || javaMajor === null || javaMajor < instance.minimumJava) {
      throw new Error("需要 Java " + instance.minimumJava + " 或更新版本才能启动");
    }

    const directory = this.instanceDirectory(instanceId);
    const child = this.spawnProcess("java", [
      "-Xms" + instance.minRamMb + "M",
      "-Xmx" + instance.maxRamMb + "M",
      "-jar",
      "paper.jar",
      "--nogui",
    ], { cwd: directory, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
    this.children.set(instanceId, child);

    let output = "";
    const readiness = new Promise<void>((resolveReady, rejectReady) => {
      const timer = setTimeout(() => rejectReady(new Error("Paper 未在 " + this.readyTimeoutMs / 1000 + " 秒内就绪")), this.readyTimeoutMs);
      const finish = (error?: Error) => {
        clearTimeout(timer);
        if (error) rejectReady(error);
        else resolveReady();
      };
      const onData = (chunk: Buffer) => {
        output += chunk.toString("utf8");
        const lines = output.split(/\r?\n/);
        output = lines.pop() ?? "";
        for (const line of lines) {
          this.onLog(instanceId, line);
          if (line.includes("Done (")) finish();
        }
      };
      child.stdout?.on("data", onData);
      child.stderr?.on("data", onData);
      child.once("error", (error) => finish(error));
      child.once("exit", (code) => finish(new Error("Paper 进程在就绪前退出，代码 " + String(code))));
    });

    try {
      await readiness;
      const health = await this.checkHealth(instanceId);
      if (!health.tcpReachable) throw new Error("Paper 已输出就绪日志，但监听端口不可达");
      const updated = { ...instance, state: "running" as const };
      await writeFile(join(directory, "instance.json"), JSON.stringify(updated, null, 2));
      return health;
    } catch (error) {
      child.kill();
      throw error;
    }
  }

  async checkHealth(instanceId: string): Promise<PaperHealth> {
    const instance = await this.readInstance(instanceId);
    const child = this.children.get(instanceId);
    const processRunning = child !== undefined && child.exitCode === null;
    const tcpReachable = processRunning && await this.probePort(instance.port);
    const state = processRunning ? (tcpReachable ? "running" : "unknown") : instance.state === "running" ? "stopped" : instance.state;
    return {
      instanceId,
      processRunning,
      tcpReachable,
      state,
      ...(child?.pid ? { pid: child.pid } : {}),
      message: processRunning ? (tcpReachable ? "Paper 进程与端口正常" : "进程存在，但监听端口尚不可达") : "Paper 进程未在本 Daemon 内运行",
    };
  }

  async stopInstance(instanceId: string): Promise<PaperHealth> {
    const instance = await this.readInstance(instanceId);
    const child = this.children.get(instanceId);
    if (child && child.exitCode === null) {
      child.kill();
      await new Promise<void>((resolveStop) => {
        if (child.exitCode !== null) return resolveStop();
        const timer = setTimeout(() => resolveStop(), 10_000);
        child.once("exit", () => { clearTimeout(timer); resolveStop(); });
      });
    }
    await writeFile(join(this.instanceDirectory(instanceId), "instance.json"), JSON.stringify({ ...instance, state: "stopped" }, null, 2));
    return this.checkHealth(instanceId);
  }

  private async readInstance(instanceId: string): Promise<PaperInstance> {
    if (!isSafeInstanceId(instanceId)) throw new Error("实例 ID 格式无效");
    try {
      return JSON.parse(await readFile(join(this.instanceDirectory(instanceId), "instance.json"), "utf8")) as PaperInstance;
    } catch {
      throw new Error("找不到实例 " + instanceId);
    }
  }

  private instanceDirectory(instanceId: string): string {
    const root = resolve(this.instancesRoot);
    const directory = resolve(root, instanceId);
    if (!isSafeInstanceId(instanceId) || !directory.startsWith(root + sep)) {
      throw new Error("实例目录超出允许范围");
    }
    return directory;
  }

  private async readJavaVersion(): Promise<{ code: number; text: string }> {
    return new Promise((resolveJava) => {
      let text = "";
      const child = this.spawnProcess("java", ["-version"], { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
      const timer = setTimeout(() => {
        child.kill();
        resolveJava({ code: -1, text: "Java version check timed out" });
      }, 8_000);
      const collect = (chunk: Buffer) => { text += chunk.toString("utf8"); };
      child.stdout?.on("data", collect);
      child.stderr?.on("data", collect);
      child.once("error", (error) => { clearTimeout(timer); resolveJava({ code: -1, text: error.message }); });
      child.once("exit", (code) => { clearTimeout(timer); resolveJava({ code: code ?? -1, text }); });
    });
  }

  private async probePort(port: number): Promise<boolean> {
    return new Promise((resolveProbe) => {
      const socket = createConnection({ host: "127.0.0.1", port });
      const finish = (reachable: boolean) => { socket.destroy(); resolveProbe(reachable); };
      socket.setTimeout(1_000);
      socket.once("connect", () => finish(true));
      socket.once("error", () => finish(false));
      socket.once("timeout", () => finish(false));
    });
  }

  private async requestJson<T>(url: string): Promise<T> {
    const response = await this.fetcher(url, {
      headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
    });
    if (!response.ok) throw new Error("PaperMC Fill API 返回 HTTP " + response.status);
    return response.json() as Promise<T>;
  }
}
