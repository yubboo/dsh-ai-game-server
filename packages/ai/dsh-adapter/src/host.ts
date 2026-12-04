import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { z } from "zod";
import { MinecraftRuntime } from "@dsh-ai-game-server/minecraft";
import { GitHubUpdateChecker } from "./update-checker.js";

declare const __DSH_PLUGIN_VERSION__: string | undefined;
const BUILD_PLUGIN_VERSION = typeof __DSH_PLUGIN_VERSION__ === "string" ? __DSH_PLUGIN_VERSION__ : "0.1.0";

function readLivePluginVersion(): string {
  try {
    const raw = readFileSync(new URL("../package.json", import.meta.url), "utf8");
    const parsed = JSON.parse(raw) as { version?: string };
    if (typeof parsed.version === "string" && parsed.version.trim()) {
      return parsed.version.trim();
    }
  } catch {
    // Fallback to build-time injected version.
  }
  return BUILD_PLUGIN_VERSION;
}

/**
 * 极薄的 DSH 原生宿主插件接口声明（不强依赖 DSH 运行时包，兼容官方 DSH 升级）。
 */
interface DshToolDefinition {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  timeoutMs?: number;
  isConcurrencySafe?: (args: unknown) => boolean;
  output: {
    schema: Record<string, unknown>;
    render: (args: unknown, value: unknown) => Array<{ type: "text"; text: string }>;
  };
  execute: (args: unknown, exec?: { signal?: AbortSignal }) => Promise<unknown>;
}

interface DshPreToolExecution {
  readonly name: string;
  readonly arguments: unknown;
}

type DshPreToolDecision =
  | { kind: "allow" }
  | { kind: "deny"; reason: string }
  | { kind: "ask"; reason?: string; displayReason?: { en: string; zh?: string; [k: string]: string | undefined } };

interface DshPluginManager {
  updateBundle?: (
    name: string,
    version: string,
    options?: { spec?: string },
  ) => Promise<unknown>;
}

interface DshAgentPresetConfig {
  id: string;
  name: string;
  description: string;
  order?: number;
  plugins: Array<{
    id: string;
    name: string;
    config?: Record<string, unknown>;
  }>;
}

interface DshAgentPresets {
  register?: (preset: DshAgentPresetConfig) => (() => void) | Promise<(() => void) | void> | void;
}

interface DshContext {
  tools?: {
    register: (definition: DshToolDefinition) => () => void;
  };
  webServer?: {
    register: (route: {
      kind: "exact" | "prefix";
      path: string;
      handler: (req: IncomingMessage, res: ServerResponse) => void | Promise<void>;
    }) => () => void;
  };
  pluginManager?: DshPluginManager;
  agentPresets?: DshAgentPresets;
  homePaths?: {
    home?: string;
    data?: string;
  };
  inject?: (deps: string[], callback: (scopedCtx: DshContext) => void) => void;
  effect: (callback: () => void | (() => void | Promise<void>), label?: string) => void;
  on: (event: string, listener: (...args: any[]) => any) => () => void;
}

export interface DshGameServerConfig {
  instancesDir?: string;
}

export const name = "dsh-ai-game-server";
export const inject = ["tools", "webServer"];

const MUTATING_TOOLS = new Set([
  "minecraft_instance_create",
  "minecraft_instance_start",
  "minecraft_instance_stop",
]);

const GAME_SERVER_AGENT_PRESET: DshAgentPresetConfig = {
  id: "game-server",
  name: "游戏服务器运维",
  description: "Minecraft 五大类多核心开服、环境检测、日志排障与受控审批运维专属模式，不开放宿主机通用 Shell。",
  order: 60,
  plugins: [
    {
      id: "system-prompt",
      name: "@deepseek-ai/dsh-system-prompt",
      config: {
        includeHarnessIdentity: true,
        includeRuntimeContext: true,
        personaPrefix: [
          "你是「游戏服务器运维助手」，专注于帮助用户安全、高效地搭建和维护 Minecraft（原版端 / 插件端 / 模组端 / 混合端 / 群组端）等游戏服务端。",
          "工作规范：",
          "1. 排查状态优先调用只读工具：minecraft_cores_list、minecraft_versions_list、minecraft_env_check、minecraft_instances_list、minecraft_instance_health、minecraft_logs_tail、minecraft_files_read。",
          "2. 执行建服、启动、停止等变更工具前，先向用户说明将要执行的操作与参数，并通过 DSH 原生审批确认。",
          "3. 创建 Minecraft 服务端前，必须先确认用户明确同意 Mojang EULA（https://aka.ms/MinecraftEULA），未经同意严禁传入 eulaAccepted=true。",
          "4. 严禁尝试使用通用宿主机 Shell、读写实例沙箱之外的文件或访问 Docker Socket；所有文件读取均通过受控工具完成。",
          "5. 遇到启动失败或崩溃时，先拉取最近日志与健康状态，给出清晰原因和可执行的修复建议。",
        ].join("\n"),
        toolOrder: [
          "minecraft_env_check",
          "minecraft_cores_list",
          "minecraft_versions_list",
          "minecraft_instances_list",
          "minecraft_instance_create",
          "minecraft_instance_start",
          "minecraft_instance_stop",
          "minecraft_instance_health",
          "minecraft_logs_tail",
          "minecraft_files_read",
          "game_plugin_check_update",
          "<unlisted-tools>",
        ],
      },
    },
  ],
};

function jsonOutput(): DshToolDefinition["output"] {
  return {
    schema: { type: "string" },
    render: (_args, value) => [{ type: "text", text: typeof value === "string" ? value : JSON.stringify(value, null, 2) }],
  };
}

function asJsonString(value: unknown): string {
  return JSON.stringify(value, null, 2);
}

async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buf.length;
    if (size > 512_000) throw new Error("请求体过大");
    chunks.push(buf);
  }
  if (size === 0) return {};
  return JSON.parse(Buffer.concat(chunks).toString("utf8")) as Record<string, unknown>;
}

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Cache-Control": "no-store",
  });
  res.end(body);
}

const createInstanceSchema = z
  .object({
    instanceId: z.string().min(1).max(48).regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/),
    core: z.string().min(1).max(32).default("paper"),
    minecraftVersion: z.string().min(1).max(32),
    port: z.number().int().min(1024).max(65535).default(25565),
    minRamMb: z.number().int().min(512).max(131072).default(1024),
    maxRamMb: z.number().int().min(1024).max(131072).default(4096),
    eulaAccepted: z.literal(true),
  })
  .refine((v) => v.minRamMb <= v.maxRamMb, { message: "最小内存不能高于最大内存" });

const pluginSettingsSchema = z
  .object({
    instancesDir: z.string().min(1).max(260),
    defaultCore: z.string().min(1).max(32).default("paper"),
    defaultMinecraftVersion: z.string().min(1).max(32).default("1.21.4"),
    defaultPort: z.number().int().min(1024).max(65535).default(25565),
    defaultMinRamMb: z.number().int().min(512).max(131072).default(1024),
    defaultMaxRamMb: z.number().int().min(1024).max(131072).default(4096),
    requireApproval: z.boolean().default(true),
    autoCheckUpdate: z.boolean().default(true),
  })
  .refine((v) => v.defaultMinRamMb <= v.defaultMaxRamMb, { message: "默认最小内存不能高于默认最大内存" });

type PluginSettings = z.infer<typeof pluginSettingsSchema>;

function loadPluginSettings(settingsFile: string, fallbackInstancesDir: string): PluginSettings {
  const defaults: PluginSettings = {
    instancesDir: fallbackInstancesDir,
    defaultCore: "paper",
    defaultMinecraftVersion: "1.21.4",
    defaultPort: 25565,
    defaultMinRamMb: 1024,
    defaultMaxRamMb: 4096,
    requireApproval: true,
    autoCheckUpdate: true,
  };
  try {
    const raw = readFileSync(settingsFile, "utf8");
    const parsed = pluginSettingsSchema.safeParse({ ...defaults, ...(JSON.parse(raw) as Record<string, unknown>) });
    if (parsed.success) return parsed.data;
  } catch {
    // First run or unreadable settings file; use defaults.
  }
  return defaults;
}

function savePluginSettings(settingsFile: string, next: PluginSettings): void {
  mkdirSync(dirname(settingsFile), { recursive: true });
  writeFileSync(settingsFile, JSON.stringify(next, null, 2) + "\n", "utf8");
}

export function apply(ctx: DshContext, config: DshGameServerConfig = {}): void {
  const defaultBase = join(homedir(), ".dsh", "game-servers");
  const settingsFile = join(homedir(), ".dsh", "game-server-settings.json");
  const fallbackInstancesDir = config.instancesDir?.trim() || process.env.DSH_GAME_INSTANCES_DIR || defaultBase;
  let pluginSettings = loadPluginSettings(settingsFile, fallbackInstancesDir);
  let instancesDir = pluginSettings.instancesDir;

  const recentLogs: Array<{ at: string; instanceId: string; level: string; line: string }> = [];
  const createUpdateChecker = () => new GitHubUpdateChecker({ currentVersion: readLivePluginVersion() });
  let cachedUpdateChecker = createUpdateChecker();
  let cachedCheckerVersion = readLivePluginVersion();
  const getUpdateChecker = () => {
    const liveVer = readLivePluginVersion();
    if (liveVer !== cachedCheckerVersion) {
      cachedCheckerVersion = liveVer;
      cachedUpdateChecker = new GitHubUpdateChecker({ currentVersion: liveVer });
    }
    return cachedUpdateChecker;
  };
  let pluginManagerRef: DshPluginManager | undefined;
  if (ctx.inject) {
    ctx.inject(["pluginManager"], (scopedCtx) => {
      pluginManagerRef = scopedCtx.pluginManager;
      scopedCtx.effect(() => () => {
        pluginManagerRef = undefined;
      });
    });

    // 注册专属 Agent 预设模式（「游戏服务器运维」），出现在会话模式下拉与设置中心 Agent 预设中
    ctx.inject(["agentPresets"], (scopedCtx) => {
      if (typeof scopedCtx.agentPresets?.register !== "function") return;
      scopedCtx.effect(() => {
        let disposed = false;
        let cleanup: (() => void) | undefined;
        Promise.resolve(scopedCtx.agentPresets!.register!(GAME_SERVER_AGENT_PRESET))
          .then((res) => {
            if (typeof res === "function") {
              if (disposed) {
                res();
              } else {
                cleanup = res;
              }
            }
          })
          .catch(() => {
            // Optional preset registration; never block plugin activation.
          });
        return () => {
          disposed = true;
          cleanup?.();
        };
      }, "dsh-ai-game-server:agent-preset");
    });
  }
  let runtime = new MinecraftRuntime(instancesDir, {
    onLog: (instanceId, line, level) => {
      recentLogs.push({ at: new Date().toISOString(), instanceId, level, line });
      if (recentLogs.length > 500) recentLogs.splice(0, recentLogs.length - 500);
    },
  });

  // 插件卸载或 DSH 关闭时，优雅发送 stop 停止所有运行中的游戏服务端
  ctx.effect(() => {
    return () => runtime.dispose();
  }, "dsh-ai-game-server:runtime-dispose");

  // 1. 注册 DSH 原生工具（大肥鱼直接调用，无需额外 MCP/Token）
  if (ctx.tools) {
    const tools: DshToolDefinition[] = [
      {
        name: "minecraft_cores_list",
        description: "列出支持的 Minecraft 服务端五大类核心（原版端/插件端/模组端/混合端/群组端）及实现状态。",
        parameters: {
          type: "object",
          properties: {
            includePlanned: { type: "boolean", description: "是否包含计划接入的核心，默认 true" },
          },
        },
        timeoutMs: 15_000,
        isConcurrencySafe: () => true,
        output: jsonOutput(),
        execute: async (raw) => {
          const args = (raw ?? {}) as { includePlanned?: boolean };
          return asJsonString({ instancesDir, cores: runtime.listCores(args.includePlanned ?? true) });
        },
      },
      {
        name: "minecraft_versions_list",
        description: "查询指定 Minecraft 服务端核心（如 paper）可用的游戏版本列表。",
        parameters: {
          type: "object",
          properties: {
            core: { type: "string", description: "核心 ID，默认 paper" },
          },
        },
        timeoutMs: 30_000,
        isConcurrencySafe: () => true,
        output: jsonOutput(),
        execute: async (raw) => {
          const args = (raw ?? {}) as { core?: string };
          const core = args.core || "paper";
          const versions = await runtime.listVersions(core);
          return asJsonString({ core, versions });
        },
      },
      {
        name: "minecraft_environment_check",
        description: "检查本机 Java 版本是否满足指定 Minecraft 核心与游戏版本的最低要求。",
        parameters: {
          type: "object",
          properties: {
            core: { type: "string", description: "核心 ID，默认 paper" },
            minecraftVersion: { type: "string", description: "Minecraft 版本号，例如 1.21.4" },
          },
          required: ["minecraftVersion"],
        },
        timeoutMs: 30_000,
        isConcurrencySafe: () => true,
        output: jsonOutput(),
        execute: async (raw) => {
          const args = z.object({ core: z.string().default("paper"), minecraftVersion: z.string().min(1) }).parse(raw ?? {});
          return asJsonString(await runtime.checkEnvironment(args.core, args.minecraftVersion));
        },
      },
      {
        name: "minecraft_instances_list",
        description: "列出本地磁盘上所有已创建的 Minecraft 游戏服务器实例及运行状态。",
        parameters: { type: "object", properties: {} },
        timeoutMs: 15_000,
        isConcurrencySafe: () => true,
        output: jsonOutput(),
        execute: async () => asJsonString({ instancesDir, instances: await runtime.listInstances() }),
      },
      {
        name: "minecraft_instance_create",
        description: "下载并校验 SHA-256 创建本地 Minecraft 服务端实例。必须由用户明确同意 Mojang EULA（eulaAccepted=true）并通过审批。",
        parameters: {
          type: "object",
          properties: {
            instanceId: { type: "string", description: "实例 ID（字母数字下划线连字符）" },
            core: { type: "string", description: "核心 ID，默认 paper" },
            minecraftVersion: { type: "string", description: "Minecraft 版本，例如 1.21.4" },
            port: { type: "integer", description: "服务端端口，默认 25565" },
            minRamMb: { type: "integer", description: "最小内存 MB，默认 1024" },
            maxRamMb: { type: "integer", description: "最大内存 MB，默认 4096" },
            eulaAccepted: { type: "boolean", description: "必须为 true（用户已明确同意 https://aka.ms/MinecraftEULA）" },
          },
          required: ["instanceId", "minecraftVersion", "eulaAccepted"],
        },
        timeoutMs: 300_000,
        isConcurrencySafe: () => false,
        output: jsonOutput(),
        execute: async (raw) => {
          const input = createInstanceSchema.parse(raw ?? {});
          return asJsonString(await runtime.createInstance(input));
        },
      },
      {
        name: "minecraft_instance_start",
        description: "启动指定的本地 Minecraft 服务端实例并探测监听端口就绪。",
        parameters: {
          type: "object",
          properties: { instanceId: { type: "string", description: "实例 ID" } },
          required: ["instanceId"],
        },
        timeoutMs: 240_000,
        isConcurrencySafe: () => false,
        output: jsonOutput(),
        execute: async (raw) => {
          const { instanceId } = z.object({ instanceId: z.string().min(1) }).parse(raw ?? {});
          return asJsonString(await runtime.startInstance(instanceId));
        },
      },
      {
        name: "minecraft_instance_stop",
        description: "向指定 Minecraft 实例发送优雅停服指令（stop）保存存档并退出。",
        parameters: {
          type: "object",
          properties: { instanceId: { type: "string", description: "实例 ID" } },
          required: ["instanceId"],
        },
        timeoutMs: 60_000,
        isConcurrencySafe: () => false,
        output: jsonOutput(),
        execute: async (raw) => {
          const { instanceId } = z.object({ instanceId: z.string().min(1) }).parse(raw ?? {});
          return asJsonString(await runtime.stopInstance(instanceId));
        },
      },
      {
        name: "minecraft_instance_health",
        description: "检查指定 Minecraft 实例的进程存活与监听端口连通状态。",
        parameters: {
          type: "object",
          properties: { instanceId: { type: "string", description: "实例 ID" } },
          required: ["instanceId"],
        },
        timeoutMs: 15_000,
        isConcurrencySafe: () => true,
        output: jsonOutput(),
        execute: async (raw) => {
          const { instanceId } = z.object({ instanceId: z.string().min(1) }).parse(raw ?? {});
          return asJsonString(await runtime.checkHealth(instanceId));
        },
      },
      {
        name: "minecraft_logs_tail",
        description: "读取指定 Minecraft 实例最近的控制台日志或 logs/latest.log，可按关键字（如 ERROR/WARN）检索排障。",
        parameters: {
          type: "object",
          properties: {
            instanceId: { type: "string", description: "实例 ID" },
            lines: { type: "integer", description: "返回行数，默认 100，最大 500" },
            keyword: { type: "string", description: "可选过滤关键字，例如 ERROR" },
          },
          required: ["instanceId"],
        },
        timeoutMs: 15_000,
        isConcurrencySafe: () => true,
        output: jsonOutput(),
        execute: async (raw) => {
          const args = z
            .object({
              instanceId: z.string().min(1),
              lines: z.number().int().min(1).max(500).optional(),
              keyword: z.string().optional(),
            })
            .parse(raw ?? {});
          return asJsonString(await runtime.tailLogs(args.instanceId, args.lines ?? 100, args.keyword));
        },
      },
      {
        name: "minecraft_files_read",
        description: "只读获取实例沙箱内的配置文件或崩溃报告（如 server.properties、plugins/*/config.yml、crash-reports/*）。严禁越出实例目录。",
        parameters: {
          type: "object",
          properties: {
            instanceId: { type: "string", description: "实例 ID" },
            relativePath: { type: "string", description: "实例目录内相对路径，如 server.properties" },
          },
          required: ["instanceId", "relativePath"],
        },
        timeoutMs: 15_000,
        isConcurrencySafe: () => true,
        output: jsonOutput(),
        execute: async (raw) => {
          const args = z.object({ instanceId: z.string().min(1), relativePath: z.string().min(1) }).parse(raw ?? {});
          return asJsonString(await runtime.readInstanceFile(args.instanceId, args.relativePath));
        },
      },
      {
        name: "game_plugin_check_update",
        description: "检查 dsh-ai-game-server 插件在 GitHub 仓库上是否有新版本可更新。",
        parameters: {
          type: "object",
          properties: {
            force: { type: "boolean", description: "是否跳过缓存强制重新检查，默认 false" },
          },
        },
        timeoutMs: 15_000,
        isConcurrencySafe: () => true,
        output: jsonOutput(),
        execute: async (raw) => {
          const args = (raw ?? {}) as { force?: boolean };
          return asJsonString(await getUpdateChecker().check(Boolean(args.force)));
        },
      },
    ];

    for (const def of tools) {
      ctx.effect(() => ctx.tools!.register(def), `dsh-ai-game-server:tool:${def.name}`);
    }

    // 2. 挂载 DSH 原生审批门禁（变更操作弹出 DSH 原生审批卡片；未同意 EULA 直接拒绝）
    ctx.on("tools/pre-execute", async (exec: DshPreToolExecution, next: () => Promise<DshPreToolDecision>) => {
      if (!MUTATING_TOOLS.has(exec.name)) {
        return next();
      }
      if (exec.name === "minecraft_instance_create") {
        const args = (exec.arguments ?? {}) as { eulaAccepted?: unknown; instanceId?: string; core?: string; minecraftVersion?: string };
        if (args.eulaAccepted !== true) {
          return {
            kind: "deny",
            reason: "创建 Minecraft 实例前必须由用户明确同意 Mojang EULA (https://aka.ms/MinecraftEULA) 并传入 eulaAccepted=true。",
          };
        }
        return {
          kind: "ask",
          reason: `Create Minecraft instance ${args.instanceId ?? ""} (${args.core ?? "paper"} ${args.minecraftVersion ?? ""}) with EULA accepted.`,
          displayReason: {
            en: `Allow creating Minecraft server "${args.instanceId ?? ""}" (${args.core ?? "paper"} ${args.minecraftVersion ?? ""})?`,
            zh: `是否批准创建 Minecraft 服务端「${args.instanceId ?? ""}」（${args.core ?? "paper"} ${args.minecraftVersion ?? ""}，已确认 Mojang EULA）？`,
          },
        };
      }
      const args = (exec.arguments ?? {}) as { instanceId?: string };
      const isStart = exec.name === "minecraft_instance_start";
      return {
        kind: "ask",
        reason: `${isStart ? "Start" : "Stop"} Minecraft instance ${args.instanceId ?? ""}.`,
        displayReason: {
          en: `Allow ${isStart ? "starting" : "stopping"} Minecraft server "${args.instanceId ?? ""}"?`,
          zh: `是否批准${isStart ? "启动" : "优雅停止"} Minecraft 服务端「${args.instanceId ?? ""}」？`,
        },
      };
    });
  }

  // 3. 在 DSH 自身 WebServer 上挂载同源控制面板 API（零额外端口，直接供 DSH 右侧边栏面板调用）
  const mountWebRoutes = (targetCtx: DshContext) => {
    if (!targetCtx.webServer) return;
    targetCtx.effect(
      () =>
        targetCtx.webServer!.register({
          kind: "prefix",
          path: "/api/dsh-game-server",
          handler: async (req, res) => {
            const url = new URL(req.url ?? "/", "http://127.0.0.1");
            const subPath = url.pathname.replace(/^\/api\/dsh-game-server/, "") || "/";
            try {
              if (req.method === "GET" && subPath === "/state") {
                const instances = await runtime.listInstances();
                sendJson(res, 200, {
                  pluginVersion: readLivePluginVersion(),
                  instancesDir,
                  settings: pluginSettings,
                  cores: runtime.listCores(true),
                  instances,
                  logs: recentLogs.slice(-100),
                });
                return;
              }
              if (req.method === "GET" && subPath === "/settings") {
                sendJson(res, 200, {
                  settings: pluginSettings,
                  settingsFile,
                  pluginVersion: readLivePluginVersion(),
                });
                return;
              }
              if (req.method === "POST" && subPath === "/settings") {
                const body = await readJsonBody(req);
                const merged = pluginSettingsSchema.parse({
                  ...pluginSettings,
                  ...body,
                  instancesDir:
                    typeof body.instancesDir === "string" && body.instancesDir.trim()
                      ? body.instancesDir.trim()
                      : pluginSettings.instancesDir,
                });
                const dirChanged = merged.instancesDir !== pluginSettings.instancesDir;
                savePluginSettings(settingsFile, merged);
                pluginSettings = merged;
                if (dirChanged) {
                  instancesDir = merged.instancesDir;
                  runtime = new MinecraftRuntime(instancesDir, {
                    onLog: (instanceId, line, level) => {
                      recentLogs.push({ at: new Date().toISOString(), instanceId, level, line });
                      if (recentLogs.length > 500) recentLogs.splice(0, recentLogs.length - 500);
                    },
                  });
                }
                sendJson(res, 200, {
                  ok: true,
                  settings: pluginSettings,
                  settingsFile,
                });
                return;
              }
              if (req.method === "GET" && subPath === "/update-check") {
                const force = url.searchParams.get("force") === "1" || url.searchParams.get("force") === "true";
                const status = await getUpdateChecker().check(force);
                sendJson(res, 200, {
                  ...status,
                  canSelfUpdate: typeof pluginManagerRef?.updateBundle === "function",
                });
                return;
              }
              if (req.method === "POST" && subPath === "/self-update") {
                if (typeof pluginManagerRef?.updateBundle !== "function") {
                  sendJson(res, 501, {
                    ok: false,
                    error: "当前 DSH 环境未暴露 pluginManager.updateBundle，请点击右上角「卸载」后重新安装。",
                  });
                  return;
                }
                const status = await getUpdateChecker().check(true);
                if (!status.latestVersion) {
                  sendJson(res, 400, { ok: false, error: status.error ?? "未检测到可用版本号" });
                  return;
                }
                const spec = status.latestCommitFull
                  ? `github:yubboo/dsh-ai-game-server#${status.latestCommitFull}`
                  : "github:yubboo/dsh-ai-game-server";
                const result = await pluginManagerRef.updateBundle(name, status.latestVersion, { spec });
                if (result && typeof result === "object" && "ok" in result && (result as { ok?: unknown }).ok === false) {
                  const r = result as { error?: unknown; message?: unknown };
                  sendJson(res, 500, {
                    ok: false,
                    error: String(r.error ?? r.message ?? JSON.stringify(result)),
                    result,
                  });
                  return;
                }
                const appState =
                  result && typeof result === "object" && "application" in result
                    ? String((result as { application?: unknown }).application ?? "")
                    : "applied";
                sendJson(res, 200, {
                  ok: true,
                  targetVersion: status.latestVersion,
                  application: appState || "applied",
                  result,
                });
                return;
              }
              if (req.method === "POST" && subPath === "/env-check") {
                const body = await readJsonBody(req);
                const core = typeof body.core === "string" ? body.core : "paper";
                const mcVersion = typeof body.minecraftVersion === "string" ? body.minecraftVersion : "1.21.4";
                sendJson(res, 200, await runtime.checkEnvironment(core, mcVersion));
                return;
              }
              if (req.method === "POST" && subPath === "/instances") {
                const input = createInstanceSchema.parse(await readJsonBody(req));
                sendJson(res, 201, await runtime.createInstance(input));
                return;
              }
              const actionMatch = subPath.match(/^\/instances\/([a-zA-Z0-9_-]+)\/(start|stop|health|logs)$/);
              if (actionMatch) {
                const id = actionMatch[1]!;
                const action = actionMatch[2]!;
                if (action === "start" && req.method === "POST") {
                  sendJson(res, 200, await runtime.startInstance(id));
                  return;
                }
                if (action === "stop" && req.method === "POST") {
                  sendJson(res, 200, await runtime.stopInstance(id));
                  return;
                }
                if (action === "health" && req.method === "GET") {
                  sendJson(res, 200, await runtime.checkHealth(id));
                  return;
                }
                if (action === "logs" && req.method === "GET") {
                  const keyword = url.searchParams.get("keyword") ?? undefined;
                  sendJson(res, 200, await runtime.tailLogs(id, 120, keyword));
                  return;
                }
              }
              sendJson(res, 404, { error: "找不到接口" });
            } catch (error) {
              sendJson(res, 400, { error: error instanceof Error ? error.message : String(error) });
            }
          },
        }),
      "dsh-ai-game-server:web-routes",
    );
  };

  if (ctx.webServer) {
    mountWebRoutes(ctx);
  } else if (ctx.inject) {
    ctx.inject(["webServer"], mountWebRoutes);
  }
}

export default { name, inject, apply };
