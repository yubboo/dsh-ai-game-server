import type { MinecraftRuntime } from "@dsh-ai-game-server/minecraft";
import type { GitHubUpdateChecker } from "../update-checker.js";
import {
  createInstanceSchema,
  type DshContext,
  type DshPreToolDecision,
  type DshPreToolExecution,
  type DshToolDefinition,
} from "./types.js";

const MUTATING_TOOLS = new Set([
  "minecraft_instance_create",
  "minecraft_instance_start",
  "minecraft_instance_stop",
]);

function jsonOutput(): DshToolDefinition["output"] {
  return {
    schema: { type: "string" },
    render: (_args, value) => [{ type: "text", text: typeof value === "string" ? value : JSON.stringify(value, null, 2) }],
  };
}

function asJsonString(value: unknown): string {
  return JSON.stringify(value, null, 2);
}

export interface HostToolsDeps {
  getRuntime: () => MinecraftRuntime;
  getInstancesDir: () => string;
  getUpdateChecker: () => GitHubUpdateChecker;
}

export function registerNativeTools(ctx: DshContext, deps: HostToolsDeps): void {
  if (!ctx.tools) return;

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
        return asJsonString({
          instancesDir: deps.getInstancesDir(),
          cores: deps.getRuntime().listCores(args.includePlanned ?? true),
        });
      },
    },
    {
      name: "minecraft_versions_list",
      description: "查询指定 Minecraft 服务端核心（目前 paper 已实装）可用的官方版本号列表。",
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
        return asJsonString(await deps.getRuntime().listVersions(args.core ?? "paper"));
      },
    },
    {
      name: "minecraft_env_check",
      description: "检查本机 Java 版本、实例目录与所选 Minecraft 核心/版本的兼容性。",
      parameters: {
        type: "object",
        properties: {
          core: { type: "string", description: "核心 ID，默认 paper" },
          minecraftVersion: { type: "string", description: "Minecraft 版本，默认 1.21.4" },
        },
      },
      timeoutMs: 15_000,
      isConcurrencySafe: () => true,
      output: jsonOutput(),
      execute: async (raw) => {
        const args = (raw ?? {}) as { core?: string; minecraftVersion?: string };
        return asJsonString(await deps.getRuntime().checkEnvironment(args.core ?? "paper", args.minecraftVersion ?? "1.21.4"));
      },
    },
    {
      name: "minecraft_instances_list",
      description: "列出当前托管的所有 Minecraft 服务端实例及其运行状态。",
      parameters: { type: "object", properties: {} },
      timeoutMs: 15_000,
      isConcurrencySafe: () => true,
      output: jsonOutput(),
      execute: async () => asJsonString(await deps.getRuntime().listInstances()),
    },
    {
      name: "minecraft_instance_create",
      description: "创建 Minecraft 服务端实例（Paper 通过 Fill v3 下载并流式校验 SHA-256；必须由用户明确同意 Mojang EULA 后传入 eulaAccepted=true）。",
      parameters: {
        type: "object",
        required: ["instanceId", "minecraftVersion", "eulaAccepted"],
        properties: {
          instanceId: { type: "string", description: "实例 ID，仅允许字母、数字、连字符和下划线" },
          core: { type: "string", description: "服务端核心 ID，默认 paper" },
          minecraftVersion: { type: "string", description: "Minecraft 版本号，例如 1.21.4" },
          port: { type: "integer", description: "监听端口，默认 25565" },
          minRamMb: { type: "integer", description: "最小内存 MB，默认 1024" },
          maxRamMb: { type: "integer", description: "最大内存 MB，默认 4096" },
          eulaAccepted: { type: "boolean", description: "是否已获用户明确同意 Mojang EULA，必须为 true" },
        },
      },
      timeoutMs: 300_000,
      isConcurrencySafe: () => false,
      output: jsonOutput(),
      execute: async (raw) => {
        const parsed = createInstanceSchema.parse(raw ?? {});
        return asJsonString(await deps.getRuntime().createInstance(parsed));
      },
    },
    {
      name: "minecraft_instance_start",
      description: "启动指定的 Minecraft 服务端实例。",
      parameters: {
        type: "object",
        required: ["instanceId"],
        properties: {
          instanceId: { type: "string", description: "实例 ID" },
        },
      },
      timeoutMs: 120_000,
      isConcurrencySafe: () => false,
      output: jsonOutput(),
      execute: async (raw) => {
        const args = (raw ?? {}) as { instanceId: string };
        return asJsonString(await deps.getRuntime().startInstance(args.instanceId));
      },
    },
    {
      name: "minecraft_instance_stop",
      description: "向 Minecraft 服务端 stdin 发送 stop 指令进行优雅停服（绝不暴力 kill）。",
      parameters: {
        type: "object",
        required: ["instanceId"],
        properties: {
          instanceId: { type: "string", description: "实例 ID" },
        },
      },
      timeoutMs: 60_000,
      isConcurrencySafe: () => false,
      output: jsonOutput(),
      execute: async (raw) => {
        const args = (raw ?? {}) as { instanceId: string };
        return asJsonString(await deps.getRuntime().stopInstance(args.instanceId));
      },
    },
    {
      name: "minecraft_instance_health",
      description: "检查指定 Minecraft 实例的进程与 TCP 端口健康状态。",
      parameters: {
        type: "object",
        required: ["instanceId"],
        properties: {
          instanceId: { type: "string", description: "实例 ID" },
        },
      },
      timeoutMs: 15_000,
      isConcurrencySafe: () => true,
      output: jsonOutput(),
      execute: async (raw) => {
        const args = (raw ?? {}) as { instanceId: string };
        return asJsonString(await deps.getRuntime().checkHealth(args.instanceId));
      },
    },
    {
      name: "minecraft_logs_tail",
      description: "读取指定 Minecraft 实例最近的控制台日志，支持按关键词过滤排障。",
      parameters: {
        type: "object",
        required: ["instanceId"],
        properties: {
          instanceId: { type: "string", description: "实例 ID" },
          lines: { type: "integer", description: "返回行数，默认 80，上限 500" },
          keyword: { type: "string", description: "可选过滤关键词（如 ERROR / Exception）" },
        },
      },
      timeoutMs: 15_000,
      isConcurrencySafe: () => true,
      output: jsonOutput(),
      execute: async (raw) => {
        const args = (raw ?? {}) as { instanceId: string; lines?: number; keyword?: string };
        return asJsonString(await deps.getRuntime().tailLogs(args.instanceId, args.lines ?? 80, args.keyword));
      },
    },
    {
      name: "minecraft_files_read",
      description: "在实例沙箱内只读查看白名单配置文件（如 server.properties / bukkit.yml / spigot.yml / eula.txt）。",
      parameters: {
        type: "object",
        required: ["instanceId", "relativePath"],
        properties: {
          instanceId: { type: "string", description: "实例 ID" },
          relativePath: { type: "string", description: "实例目录内相对路径，例如 server.properties" },
        },
      },
      timeoutMs: 15_000,
      isConcurrencySafe: () => true,
      output: jsonOutput(),
      execute: async (raw) => {
        const args = (raw ?? {}) as { instanceId: string; relativePath: string };
        return asJsonString(await deps.getRuntime().readInstanceFile(args.instanceId, args.relativePath));
      },
    },
    {
      name: "game_plugin_check_update",
      description: "检查 dsh-ai-game-server 插件在 GitHub 上是否有新版本可更新。",
      parameters: {
        type: "object",
        properties: {
          force: { type: "boolean", description: "是否忽略 5 分钟缓存强制重新检查，默认 false" },
        },
      },
      timeoutMs: 15_000,
      isConcurrencySafe: () => true,
      output: jsonOutput(),
      execute: async (raw) => {
        const args = (raw ?? {}) as { force?: boolean };
        return asJsonString(await deps.getUpdateChecker().check(Boolean(args.force)));
      },
    },
  ];

  for (const def of tools) {
    ctx.effect(() => ctx.tools!.register(def), `dsh-ai-game-server:tool:${def.name}`);
  }

  // 挂载 DSH 原生审批门禁（变更操作弹出 DSH 原生审批卡片；未同意 EULA 直接拒绝）
  ctx.on("tools/pre-execute", async (exec: DshPreToolExecution, next: () => Promise<DshPreToolDecision>) => {
    if (!MUTATING_TOOLS.has(exec.name)) {
      return next();
    }
    if (exec.name === "minecraft_instance_create") {
      const args = (exec.arguments ?? {}) as {
        eulaAccepted?: unknown;
        instanceId?: string;
        core?: string;
        minecraftVersion?: string;
      };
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
