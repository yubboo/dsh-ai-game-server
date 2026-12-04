import type { DshAgentPresetConfig, DshContext } from "./types.js";

export const GAME_SERVER_AGENT_PRESET: DshAgentPresetConfig = {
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

export function registerAgentPreset(ctx: DshContext): void {
  if (!ctx.inject) return;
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
