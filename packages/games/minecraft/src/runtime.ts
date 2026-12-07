import { createHash } from "node:crypto";
import { spawn as nodeSpawn, type ChildProcess } from "node:child_process";
import { createWriteStream } from "node:fs";
import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from "node:fs/promises";
import { createConnection } from "node:net";
import { dirname, join, normalize, resolve, sep } from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { MinecraftCoreInfo, MinecraftInstanceSummary } from "@dsh-ai-game-server/contracts-core";
import { PLANNED_MINECRAFT_CORES } from "./cores/catalog.js";
import { PaperCoreProvider } from "./cores/paper.js";
import { VanillaCoreProvider } from "./cores/vanilla.js";
import type {
  Fetcher,
  MinecraftCommandResult,
  MinecraftCoreProvider,
  MinecraftCreateInput,
  MinecraftEnvironment,
  MinecraftFileReadResult,
  MinecraftFileWriteResult,
  MinecraftHealth,
  MinecraftLogTailResult,
  SpawnProcess,
} from "./types.js";

const STARTUP_LOG_TIMEOUT_MS = 180_000;
const GRACEFUL_STOP_TIMEOUT_MS = 15_000;
const MAX_MEMORY_LOG_LINES = 500;
const MAX_SANDBOX_READ_BYTES = 256 * 1024;
const MAX_SANDBOX_WRITE_BYTES = 512 * 1024;
const ALLOWED_WRITE_EXTENSIONS = new Set([".properties", ".yml", ".yaml", ".json", ".toml", ".txt"]);
const FORBIDDEN_WRITE_FILES = new Set(["eula.txt", "instance.json"]);
const SERVER_DOWNLOAD_USER_AGENT = "dsh-ai-game-server (Minecraft server manager)";

export interface MinecraftRuntimeOptions {
  fetcher?: Fetcher;
  spawnProcess?: SpawnProcess;
  readyTimeoutMs?: number;
  stopTimeoutMs?: number;
  onLog?: (instanceId: string, line: string, level: "info" | "warn" | "error") => void;
}

export function parseJavaMajor(text: string): number | null {
  const match = text.match(/(?:openjdk|java) version "([^"]+)"|(?:openjdk|java) ([0-9][^\s]*)/i);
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

function classifyLogLevel(line: string): "info" | "warn" | "error" {
  if (/\b(ERROR|FATAL|Exception|Caused by:)\b/i.test(line)) return "error";
  if (/\bWARN(ING)?\b/i.test(line)) return "warn";
  return "info";
}

export class MinecraftRuntime {
  private readonly fetcher: Fetcher;
  private readonly spawnProcess: SpawnProcess;
  private readonly readyTimeoutMs: number;
  private readonly stopTimeoutMs: number;
  private readonly onLog: (instanceId: string, line: string, level: "info" | "warn" | "error") => void;
  private readonly cores = new Map<string, MinecraftCoreProvider>();
  private readonly children = new Map<string, ChildProcess>();
  private readonly logBuffers = new Map<string, string[]>();

  constructor(private readonly instancesRoot: string, options: MinecraftRuntimeOptions = {}) {
    this.fetcher = options.fetcher ?? fetch;
    this.spawnProcess = options.spawnProcess ?? nodeSpawn;
    this.readyTimeoutMs = options.readyTimeoutMs ?? STARTUP_LOG_TIMEOUT_MS;
    this.stopTimeoutMs = options.stopTimeoutMs ?? GRACEFUL_STOP_TIMEOUT_MS;
    this.onLog = options.onLog ?? (() => {});

    this.registerCore(new PaperCoreProvider(this.fetcher));
    this.registerCore(new VanillaCoreProvider(this.fetcher));
  }

  registerCore(provider: MinecraftCoreProvider): void {
    this.cores.set(provider.info.id, provider);
  }

  listCores(includePlanned = true): MinecraftCoreInfo[] {
    const implemented = [...this.cores.values()].map((core) => core.info);
    if (!includePlanned) return implemented;
    const implementedIds = new Set(implemented.map((item) => item.id));
    return [
      ...implemented,
      ...PLANNED_MINECRAFT_CORES.filter((item) => !implementedIds.has(item.id)),
    ];
  }

  getCore(coreId: string): MinecraftCoreProvider {
    const provider = this.cores.get(coreId);
    if (!provider) {
      throw new Error(`核心 "${coreId}" 尚未实现或未注册，请先通过 minecraft.cores.list 查看已支持核心`);
    }
    return provider;
  }

  async listVersions(coreId: string): Promise<string[]> {
    return this.getCore(coreId).listVersions();
  }

  async checkEnvironment(coreId: string, minecraftVersion: string): Promise<MinecraftEnvironment> {
    const release = await this.getCore(coreId).getRelease(minecraftVersion);
    const java = await this.readJavaVersion();
    const javaMajor = parseJavaMajor(java.text);
    return {
      core: coreId,
      minecraftVersion,
      javaAvailable: java.code === 0 && javaMajor !== null,
      javaMajor,
      javaVersionText: java.text.trim(),
      requiredJava: release.minimumJava,
      compatible: java.code === 0 && javaMajor !== null && javaMajor >= release.minimumJava,
    };
  }

  async createInstance(input: MinecraftCreateInput): Promise<MinecraftInstanceSummary> {
    if (input.eulaAccepted !== true) {
      throw new Error("创建实例前必须由用户明确确认 Minecraft EULA");
    }
    if (!isSafeInstanceId(input.instanceId)) {
      throw new Error("实例 ID 格式无效");
    }
    if (input.maxRamMb < input.minRamMb) {
      throw new Error("最大内存不能低于最小内存");
    }

    const provider = this.getCore(input.core);
    const release = await provider.getRelease(input.minecraftVersion);
    const java = await this.readJavaVersion();
    const javaMajor = parseJavaMajor(java.text);
    if (java.code !== 0 || javaMajor === null || javaMajor < release.minimumJava) {
      throw new Error(
        java.code === 0 && javaMajor !== null
          ? `当前 Java ${javaMajor} 低于 ${provider.info.name} 要求的 Java ${release.minimumJava}`
          : `未找到可用的 Java，请先安装 Java ${release.minimumJava} 或更新版本`,
      );
    }

    const root = resolve(this.instancesRoot);
    const directory = this.instanceDirectory(input.instanceId);
    await mkdir(root, { recursive: true });
    await mkdir(directory);

    const temporaryJar = join(directory, "server.jar.part");
    const finalJar = join(directory, "server.jar");

    try {
      const response = await this.fetcher(release.url, {
        headers: { "User-Agent": SERVER_DOWNLOAD_USER_AGENT },
      });
      if (!response.ok || !response.body) {
        throw new Error(`服务端核心下载失败，HTTP ${response.status}`);
      }

      const hash = createHash(release.checksumAlgorithm);
      let downloadedBytes = 0;
      const hashTap = new Transform({
        transform(chunk: Buffer, _encoding, callback) {
          hash.update(chunk);
          downloadedBytes += chunk.length;
          callback(null, chunk);
        },
      });

      await pipeline(
        Readable.fromWeb(response.body as import("node:stream/web").ReadableStream),
        hashTap,
        createWriteStream(temporaryJar, { flags: "wx" }),
      );

      const digest = hash.digest("hex");
      if (release.fileSize !== undefined && downloadedBytes !== release.fileSize) {
        throw new Error(`下载文件大小校验失败（预期 ${release.fileSize} 字节，实际 ${downloadedBytes} 字节），已中止安装`);
      }
      if (digest !== release.checksum) {
        const checksumName = release.checksumAlgorithm === "sha256" ? "SHA-256" : "SHA-1";
        throw new Error(`下载文件 ${checksumName} 校验失败，已中止安装`);
      }

      await rename(temporaryJar, finalJar);

      if (provider.info.supportsPlugins) {
        await mkdir(join(directory, "plugins"), { recursive: true });
      }
      if (provider.info.supportsMods) {
        await mkdir(join(directory, "mods"), { recursive: true });
      }

      const instance: MinecraftInstanceSummary = {
        instanceId: input.instanceId,
        core: provider.info.id,
        category: provider.info.category,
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

      if (!provider.info.isProxy) {
        await writeFile(join(directory, "eula.txt"), "# User-confirmed Minecraft EULA\neula=true\n", { flag: "wx" });
        await writeFile(join(directory, "server.properties"), `server-port=${input.port}\n`, { flag: "wx" });
      }
      await writeFile(join(directory, "instance.json"), JSON.stringify(instance, null, 2), { flag: "wx" });
      return instance;
    } catch (error) {
      await rm(directory, { recursive: true, force: true });
      throw error;
    }
  }

  async listInstances(): Promise<MinecraftInstanceSummary[]> {
    await mkdir(this.instancesRoot, { recursive: true });
    const result: MinecraftInstanceSummary[] = [];
    for (const entry of await readdir(this.instancesRoot, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      try {
        const record = await this.readInstance(entry.name);
        if (record.instanceId === entry.name) {
          const child = this.children.get(record.instanceId);
          result.push({
            ...record,
            state: child && child.exitCode === null ? "running" : record.state === "running" ? "stopped" : record.state,
          });
        }
      } catch {
        // Ignore folders that are not complete instances.
      }
    }
    return result;
  }

  async startInstance(instanceId: string): Promise<MinecraftHealth> {
    const instance = await this.readInstance(instanceId);
    if (instance.eulaAccepted !== true) {
      throw new Error("实例没有已确认的 EULA 记录");
    }
    const current = this.children.get(instanceId);
    if (current && current.exitCode === null) {
      throw new Error("实例已经在运行");
    }

    const provider = this.getCore(instance.core);
    const java = await this.readJavaVersion();
    const javaMajor = parseJavaMajor(java.text);
    if (java.code !== 0 || javaMajor === null || javaMajor < instance.minimumJava) {
      throw new Error(`需要 Java ${instance.minimumJava} 或更新版本才能启动`);
    }

    const directory = this.instanceDirectory(instanceId);
    const args = provider.buildLaunchArgs(instance);
    const child = this.spawnProcess("java", args, {
      cwd: directory,
      windowsHide: true,
      stdio: ["pipe", "pipe", "pipe"],
    });
    this.children.set(instanceId, child);
    this.logBuffers.set(instanceId, []);

    let output = "";
    const handleChunk = (chunk: Buffer, onReady?: () => void) => {
      output += chunk.toString("utf8");
      const lines = output.split(/\r?\n/);
      output = lines.pop() ?? "";
      for (const line of lines) {
        if (!line) continue;
        this.recordLogLine(instanceId, line);
        if (onReady && line.includes(provider.readyLogMarker)) {
          onReady();
        }
      }
    };

    const readiness = new Promise<void>((resolveReady, rejectReady) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        rejectReady(new Error(`服务端未在 ${this.readyTimeoutMs / 1000} 秒内就绪`));
      }, this.readyTimeoutMs);

      const finish = (error?: Error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (error) rejectReady(error);
        else resolveReady();
      };

      const onData = (chunk: Buffer) => handleChunk(chunk, () => finish());
      child.stdout?.on("data", onData);
      child.stderr?.on("data", onData);
      child.once("error", (error) => finish(error));
      child.once("exit", (code) => {
        this.children.delete(instanceId);
        finish(new Error(`服务端进程在就绪前退出，退出码 ${String(code)}`));
      });
    });

    try {
      await readiness;
      const health = await this.checkHealth(instanceId);
      if (!health.tcpReachable) {
        throw new Error("服务端已输出就绪日志，但监听端口不可达");
      }
      await writeFile(join(directory, "instance.json"), JSON.stringify({ ...instance, state: "running" }, null, 2));
      return health;
    } catch (error) {
      await this.terminateChild(child, provider.stopCommand);
      this.children.delete(instanceId);
      throw error;
    }
  }

  async checkHealth(instanceId: string): Promise<MinecraftHealth> {
    const instance = await this.readInstance(instanceId);
    const child = this.children.get(instanceId);
    const processRunning = child !== undefined && child.exitCode === null;
    const tcpReachable = processRunning && await this.probePort(instance.port);
    const state = processRunning
      ? (tcpReachable ? "running" : "unknown")
      : instance.state === "running" ? "stopped" : instance.state;

    return {
      instanceId,
      core: instance.core,
      category: instance.category,
      processRunning,
      tcpReachable,
      state,
      ...(child?.pid ? { pid: child.pid } : {}),
      message: processRunning
        ? (tcpReachable ? "服务端进程与监听端口正常" : "进程运行中，但监听端口暂不可达")
        : "服务端进程未在当前 Daemon 内运行",
    };
  }

  async stopInstance(instanceId: string): Promise<MinecraftHealth> {
    const instance = await this.readInstance(instanceId);
    const child = this.children.get(instanceId);
    if (child && child.exitCode === null) {
      const stopCommand = this.cores.get(instance.core)?.stopCommand ?? "stop";
      await this.terminateChild(child, stopCommand);
    }
    this.children.delete(instanceId);
    await writeFile(
      join(this.instanceDirectory(instanceId), "instance.json"),
      JSON.stringify({ ...instance, state: "stopped" }, null, 2),
    );
    return this.checkHealth(instanceId);
  }

  async tailLogs(instanceId: string, lines = 100, keyword?: string): Promise<MinecraftLogTailResult> {
    await this.readInstance(instanceId);
    const memory = this.logBuffers.get(instanceId);
    let source: "memory" | "latest.log" | "empty" = "empty";
    let allLines: string[] = [];

    if (memory && memory.length > 0) {
      source = "memory";
      allLines = memory;
    } else {
      try {
        const latestPath = this.resolveInstanceFile(instanceId, "logs/latest.log");
        const content = await readFile(latestPath, "utf8");
        source = "latest.log";
        allLines = content.split(/\r?\n/).filter((line) => line.length > 0);
      } catch {
        source = "empty";
      }
    }

    const filtered = keyword
      ? allLines.filter((line) => line.toLowerCase().includes(keyword.toLowerCase()))
      : allLines;

    return {
      instanceId,
      source,
      lines: filtered.slice(-Math.max(1, Math.min(lines, 500))),
      totalMatched: filtered.length,
    };
  }

  async readInstanceFile(instanceId: string, relativePath: string): Promise<MinecraftFileReadResult> {
    await this.readInstance(instanceId);
    const fullPath = this.resolveInstanceFile(instanceId, relativePath);
    const info = await stat(fullPath);
    if (!info.isFile()) {
      throw new Error("目标路径不是普通文件");
    }
    const raw = await readFile(fullPath);
    const truncated = raw.byteLength > MAX_SANDBOX_READ_BYTES;
    const slice = truncated ? raw.subarray(0, MAX_SANDBOX_READ_BYTES) : raw;
    return {
      instanceId,
      relativePath: normalize(relativePath).replace(/\\/g, "/"),
      content: slice.toString("utf8"),
      truncated,
    };
  }

  async writeInstanceFile(
    instanceId: string,
    relativePath: string,
    content: string,
  ): Promise<MinecraftFileWriteResult> {
    await this.readInstance(instanceId);
    const normalizedRel = normalize(relativePath.trim()).replace(/\\/g, "/");
    const lowerRel = normalizedRel.toLowerCase();
    const extIdx = lowerRel.lastIndexOf(".");
    const ext = extIdx >= 0 ? lowerRel.slice(extIdx) : "";
    if (!ALLOWED_WRITE_EXTENSIONS.has(ext)) {
      throw new Error(`不允许写入该类型文件（仅允许 ${[...ALLOWED_WRITE_EXTENSIONS].join(" / ")} 配置文件）`);
    }
    const baseName = lowerRel.split("/").pop() ?? "";
    if (FORBIDDEN_WRITE_FILES.has(baseName)) {
      throw new Error(`禁止通过通用配置写入工具修改受保护文件 ${baseName}`);
    }
    const bytes = Buffer.byteLength(content, "utf8");
    if (bytes > MAX_SANDBOX_WRITE_BYTES) {
      throw new Error(`配置文件超出写入大小上限（最大 ${Math.round(MAX_SANDBOX_WRITE_BYTES / 1024)} KB）`);
    }

    const fullPath = this.resolveInstanceFile(instanceId, normalizedRel);
    let backupPath: string | undefined;
    try {
      const info = await stat(fullPath);
      if (info.isFile()) {
        const backupsDir = this.resolveInstanceFile(instanceId, ".backups");
        await mkdir(backupsDir, { recursive: true });
        const stamp = new Date().toISOString().replace(/[:.]/g, "-");
        const safeName = normalizedRel.replace(/[^a-zA-Z0-9._-]/g, "_");
        const backupRel = `.backups/${safeName}.${stamp}.bak`;
        const backupFull = this.resolveInstanceFile(instanceId, backupRel);
        const existing = await readFile(fullPath);
        await writeFile(backupFull, existing);
        backupPath = backupRel;
      }
    } catch {
      // File does not exist yet; proceed without backup.
    }

    await mkdir(dirname(fullPath), { recursive: true });
    await writeFile(fullPath, content, "utf8");
    this.recordLogLine(instanceId, `[ControlCenter] 已更新沙箱配置 ${normalizedRel}${backupPath ? `（已自动备份至 ${backupPath}）` : ""}`);
    return {
      instanceId,
      relativePath: normalizedRel,
      bytes,
      ...(backupPath ? { backupPath } : {}),
    };
  }

  async sendCommand(instanceId: string, command: string): Promise<MinecraftCommandResult> {
    await this.readInstance(instanceId);
    if (/[\r\n]/.test(command)) {
      throw new Error("服务端指令仅允许单行文本，禁止包含换行符");
    }
    const cleaned = command.trim().replace(/^\/+/, "");
    if (!cleaned || cleaned.length > 256) {
      throw new Error("服务端指令不能为空且长度不得超过 256 个字符");
    }
    const child = this.children.get(instanceId);
    if (!child || child.exitCode !== null || !child.stdin || child.stdin.destroyed) {
      throw new Error("实例当前未运行，无法发送控制台指令");
    }
    child.stdin.write(`${cleaned}\n`);
    const sentAt = new Date().toISOString();
    this.recordLogLine(instanceId, `[ConsoleInput] > ${cleaned}`);
    return { instanceId, command: cleaned, sentAt };
  }

  resolveInstanceFile(instanceId: string, relativePath: string): string {
    const directory = this.instanceDirectory(instanceId);
    const cleaned = relativePath.trim();
    if (!cleaned || cleaned.startsWith("/") || cleaned.startsWith("\\") || /^[a-zA-Z]:/.test(cleaned)) {
      throw new Error("只允许传入实例目录内的相对路径");
    }
    const target = resolve(directory, cleaned);
    if (target !== directory && !target.startsWith(directory + sep)) {
      throw new Error("路径越出实例沙箱范围，已拒绝访问");
    }
    return target;
  }

  async dispose(): Promise<void> {
    const running = [...this.children.keys()];
    await Promise.all(
      running.map(async (instanceId) => {
        await this.stopInstance(instanceId).catch(() => {});
      }),
    );
  }

  private recordLogLine(instanceId: string, line: string): void {
    const buffer = this.logBuffers.get(instanceId) ?? [];
    buffer.push(line);
    if (buffer.length > MAX_MEMORY_LOG_LINES) {
      buffer.splice(0, buffer.length - MAX_MEMORY_LOG_LINES);
    }
    this.logBuffers.set(instanceId, buffer);
    this.onLog(instanceId, line, classifyLogLevel(line));
  }

  private async terminateChild(child: ChildProcess, stopCommand: string): Promise<void> {
    if (child.exitCode !== null) return;

    await new Promise<void>((resolveExit) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        clearTimeout(gracefulTimer);
        clearTimeout(forceTimer);
        resolveExit();
      };

      child.once("exit", finish);

      // Prefer graceful in-band stop command via stdin so Minecraft saves worlds cleanly.
      try {
        if (child.stdin && !child.stdin.destroyed && child.stdin.writable) {
          child.stdin.write(`${stopCommand}\n`);
        }
      } catch {
        // Fallback to signal below.
      }

      const gracefulTimer = setTimeout(() => {
        if (child.exitCode === null) {
          child.kill("SIGTERM");
        }
      }, this.stopTimeoutMs);

      const forceTimer = setTimeout(() => {
        if (child.exitCode === null) {
          child.kill("SIGKILL");
        }
        finish();
      }, this.stopTimeoutMs + 5_000);
    });
  }

  private async readInstance(instanceId: string): Promise<MinecraftInstanceSummary> {
    if (!isSafeInstanceId(instanceId)) {
      throw new Error("实例 ID 格式无效");
    }
    try {
      const parsed = JSON.parse(
        await readFile(join(this.instanceDirectory(instanceId), "instance.json"), "utf8"),
      ) as Partial<MinecraftInstanceSummary>;
      return {
        instanceId: parsed.instanceId ?? instanceId,
        core: parsed.core ?? "paper",
        category: parsed.category ?? "plugin",
        minecraftVersion: parsed.minecraftVersion ?? "unknown",
        port: parsed.port ?? 25565,
        minRamMb: parsed.minRamMb ?? 1024,
        maxRamMb: parsed.maxRamMb ?? 2048,
        eulaAccepted: true,
        state: parsed.state ?? "stopped",
        createdAt: parsed.createdAt ?? new Date(0).toISOString(),
        minimumJava: parsed.minimumJava ?? 21,
        build: parsed.build ?? 0,
      };
    } catch {
      throw new Error(`找不到实例 ${instanceId}`);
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
      const child = this.spawnProcess("java", ["-version"], {
        windowsHide: true,
        stdio: ["ignore", "pipe", "pipe"],
      });
      const timer = setTimeout(() => {
        child.kill();
        resolveJava({ code: -1, text: "Java version check timed out" });
      }, 8_000);
      const collect = (chunk: Buffer) => {
        text += chunk.toString("utf8");
      };
      child.stdout?.on("data", collect);
      child.stderr?.on("data", collect);
      child.once("error", (error) => {
        clearTimeout(timer);
        resolveJava({ code: -1, text: error.message });
      });
      child.once("exit", (code) => {
        clearTimeout(timer);
        resolveJava({ code: code ?? -1, text });
      });
    });
  }

  private async probePort(port: number): Promise<boolean> {
    return new Promise((resolveProbe) => {
      const socket = createConnection({ host: "127.0.0.1", port });
      const finish = (reachable: boolean) => {
        socket.destroy();
        resolveProbe(reachable);
      };
      socket.setTimeout(1_000);
      socket.once("connect", () => finish(true));
      socket.once("error", () => finish(false));
      socket.once("timeout", () => finish(false));
    });
  }
}
