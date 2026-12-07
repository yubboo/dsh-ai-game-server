import type { Context } from "cordis";
import { z } from "zod";
import "@dsh-ai-game-server/daemon-runtime";
import { MinecraftRuntime, type MinecraftRuntimeOptions } from "./runtime.js";

export interface MinecraftPluginConfig {
  instancesDir: string;
  runtimeOptions?: MinecraftRuntimeOptions;
}

const instanceIdSchema = z.string().min(1).max(48).regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/);
const coreIdSchema = z.string().min(1).max(32).regex(/^[a-z][a-z0-9-]*$/);
const versionSchema = z.string().min(1).max(32).regex(/^[0-9A-Za-z][0-9A-Za-z.-]*$/);

export const minecraftPlugin = {
  name: "minecraft",
  inject: ["toolRegistry"],
  apply(ctx: Context, config: MinecraftPluginConfig) {
    const runtime = new MinecraftRuntime(config.instancesDir, {
      ...config.runtimeOptions,
      onLog: (instanceId, line, level) => {
        config.runtimeOptions?.onLog?.(instanceId, line, level);
        ctx.controlLink?.emitLog({
          source: "minecraft",
          instanceId,
          level,
          line,
        });
      },
    });

    ctx.on("dispose", async () => {
      await runtime.dispose();
    });

    ctx.toolRegistry.register(
      {
        name: "minecraft.cores.list",
        title: "列出 Minecraft 核心",
        description: "列出支持的 Minecraft 服务端核心大类（原版端/插件端/模组端/混合端/群组端）及实现状态。",
        category: "minecraft",
        riskLevel: "read",
        requiresApproval: false,
        timeoutMs: 15_000,
        cancellable: false,
        auditEvent: "minecraft.cores.list",
        inputSchema: z.object({
          includePlanned: z.boolean().optional(),
        }),
        handler: async (input) => runtime.listCores(input.includePlanned ?? true),
      },
      ctx,
    );

    ctx.toolRegistry.register(
      {
        name: "minecraft.versions.list",
        title: "列出核心可用版本",
        description: "查询指定 Minecraft 服务端核心（如 paper 或 vanilla）可用的游戏版本列表。",
        category: "minecraft",
        riskLevel: "read",
        requiresApproval: false,
        timeoutMs: 30_000,
        cancellable: true,
        auditEvent: "minecraft.versions.list",
        inputSchema: z.object({
          core: coreIdSchema.default("paper"),
        }),
        handler: async (input) => runtime.listVersions(input.core),
      },
      ctx,
    );

    ctx.toolRegistry.register(
      {
        name: "minecraft.environment.check",
        title: "检查运行环境",
        description: "检查当前宿主机 Java 版本是否满足指定 Minecraft 核心与游戏版本的最低要求。",
        category: "minecraft",
        riskLevel: "read",
        requiresApproval: false,
        timeoutMs: 30_000,
        cancellable: true,
        auditEvent: "minecraft.environment.check",
        inputSchema: z.object({
          core: coreIdSchema.default("paper"),
          minecraftVersion: versionSchema,
        }),
        handler: async (input) => runtime.checkEnvironment(input.core, input.minecraftVersion),
      },
      ctx,
    );

    ctx.toolRegistry.register(
      {
        name: "minecraft.instances.list",
        title: "列出本地 Minecraft 实例",
        description: "列出当前节点本地磁盘上已创建的 Minecraft 服务端实例及运行状态。",
        category: "minecraft",
        riskLevel: "read",
        requiresApproval: false,
        timeoutMs: 15_000,
        cancellable: false,
        auditEvent: "minecraft.instances.list",
        inputSchema: z.object({}),
        handler: async () => runtime.listInstances(),
      },
      ctx,
    );

    ctx.toolRegistry.register(
      {
        name: "minecraft.instance.create",
        title: "创建 Minecraft 实例",
        description: "下载并校验指定 Minecraft 服务端核心创建本地实例；必须明确传入 eulaAccepted=true 且需人工审批。",
        category: "minecraft",
        riskLevel: "high",
        requiresApproval: true,
        timeoutMs: 300_000,
        cancellable: true,
        auditEvent: "minecraft.instance.create",
        inputSchema: z
          .object({
            instanceId: instanceIdSchema,
            core: coreIdSchema.default("paper"),
            minecraftVersion: versionSchema,
            port: z.number().int().min(1024).max(65535),
            minRamMb: z.number().int().min(512).max(131072),
            maxRamMb: z.number().int().min(1024).max(131072),
            eulaAccepted: z.literal(true),
          })
          .refine((value) => value.minRamMb <= value.maxRamMb, {
            message: "最小内存不能高于最大内存",
            path: ["minRamMb"],
          }),
        lockKey: (input) => `minecraft:${input.instanceId}`,
        handler: async (input) => runtime.createInstance(input),
      },
      ctx,
    );

    ctx.toolRegistry.register(
      {
        name: "minecraft.instance.start",
        title: "启动 Minecraft 实例",
        description: "启动指定的本地 Minecraft 服务端实例并探测监听端口就绪；需要审批。",
        category: "minecraft",
        riskLevel: "medium",
        requiresApproval: true,
        timeoutMs: 240_000,
        cancellable: true,
        auditEvent: "minecraft.instance.start",
        inputSchema: z.object({ instanceId: instanceIdSchema }),
        lockKey: (input) => `minecraft:${input.instanceId}`,
        handler: async (input) => runtime.startInstance(input.instanceId),
      },
      ctx,
    );

    ctx.toolRegistry.register(
      {
        name: "minecraft.instance.stop",
        title: "优雅停止 Minecraft 实例",
        description: "向指定 Minecraft 实例发送优雅停服指令并等待保存退出；需要审批。",
        category: "minecraft",
        riskLevel: "medium",
        requiresApproval: true,
        timeoutMs: 60_000,
        cancellable: false,
        auditEvent: "minecraft.instance.stop",
        inputSchema: z.object({ instanceId: instanceIdSchema }),
        lockKey: (input) => `minecraft:${input.instanceId}`,
        handler: async (input) => runtime.stopInstance(input.instanceId),
      },
      ctx,
    );

    ctx.toolRegistry.register(
      {
        name: "minecraft.instance.health",
        title: "检查实例健康状态",
        description: "检查指定 Minecraft 实例的进程存活与监听端口连通状态。",
        category: "minecraft",
        riskLevel: "read",
        requiresApproval: false,
        timeoutMs: 15_000,
        cancellable: false,
        auditEvent: "minecraft.instance.health",
        inputSchema: z.object({ instanceId: instanceIdSchema }),
        handler: async (input) => runtime.checkHealth(input.instanceId),
      },
      ctx,
    );

    ctx.toolRegistry.register(
      {
        name: "minecraft.logs.tail",
        title: "读取实例日志",
        description: "读取指定 Minecraft 实例最近的运行日志（内存缓冲或 logs/latest.log），可按关键字（如 ERROR）过滤，用于 AI 排障。",
        category: "minecraft",
        riskLevel: "read",
        requiresApproval: false,
        timeoutMs: 15_000,
        cancellable: false,
        auditEvent: "minecraft.logs.tail",
        inputSchema: z.object({
          instanceId: instanceIdSchema,
          lines: z.number().int().min(1).max(500).optional(),
          keyword: z.string().min(1).max(120).optional(),
        }),
        handler: async (input) => runtime.tailLogs(input.instanceId, input.lines ?? 100, input.keyword),
      },
      ctx,
    );

    ctx.toolRegistry.register(
      {
        name: "minecraft.files.read",
        title: "读取实例沙箱内文件",
        description: "只读获取实例目录内的配置文件或崩溃报告（如 server.properties、plugins/*/config.yml、crash-reports/*），严禁越出实例沙箱。",
        category: "minecraft",
        riskLevel: "read",
        requiresApproval: false,
        timeoutMs: 15_000,
        cancellable: false,
        auditEvent: "minecraft.files.read",
        inputSchema: z.object({
          instanceId: instanceIdSchema,
          relativePath: z.string().min(1).max(200),
        }),
        handler: async (input) => runtime.readInstanceFile(input.instanceId, input.relativePath),
      },
      ctx,
    );

    ctx.toolRegistry.register(
      {
        name: "minecraft.files.write",
        title: "受控写入实例沙箱配置",
        description: "仅允许编辑实例沙箱内白名单配置文件（.properties/.yml/.yaml/.json/.toml/.txt，禁止修改 eula.txt 与 instance.json），写入前自动备份并需人工审批。",
        category: "minecraft",
        riskLevel: "high",
        requiresApproval: true,
        timeoutMs: 15_000,
        cancellable: false,
        auditEvent: "minecraft.files.write",
        inputSchema: z.object({
          instanceId: instanceIdSchema,
          relativePath: z.string().min(1).max(200),
          content: z.string().max(512 * 1024),
        }),
        lockKey: (input) => `minecraft:${input.instanceId}`,
        handler: async (input) => runtime.writeInstanceFile(input.instanceId, input.relativePath, input.content),
      },
      ctx,
    );

    ctx.toolRegistry.register(
      {
        name: "minecraft.command.send",
        title: "发送受控服务端指令",
        description: "向运行中的 Minecraft 实例 stdin 发送单行受控指令（如 list、save-all、say、whitelist），需人工审批并记录审计。",
        category: "minecraft",
        riskLevel: "medium",
        requiresApproval: true,
        timeoutMs: 15_000,
        cancellable: false,
        auditEvent: "minecraft.command.send",
        inputSchema: z.object({
          instanceId: instanceIdSchema,
          command: z.string().min(1).max(256),
        }),
        lockKey: (input) => `minecraft:${input.instanceId}`,
        handler: async (input) => runtime.sendCommand(input.instanceId, input.command),
      },
      ctx,
    );
  },
};
