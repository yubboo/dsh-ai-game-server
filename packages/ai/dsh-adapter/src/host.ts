import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { MinecraftRuntime } from "@dsh-ai-game-server/minecraft";
import { registerAgentPreset } from "./host/agent-preset.js";
import { loadPluginSettings, type PluginSettings } from "./host/settings-store.js";
import { registerNativeTools } from "./host/tools.js";
import type { DshContext, DshGameServerConfig, DshPluginManager, RecentLogEntry } from "./host/types.js";
import { registerWebRoutes } from "./host/web-routes.js";
import { GitHubUpdateChecker } from "./update-checker.js";

export type { DshGameServerConfig } from "./host/types.js";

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

export const name = "dsh-ai-game-server";
export const inject = ["tools", "webServer"];

export function apply(ctx: DshContext, config: DshGameServerConfig = {}): void {
  const defaultBase = join(homedir(), ".dsh", "game-servers");
  const settingsFile = join(homedir(), ".dsh", "game-server-settings.json");
  const fallbackInstancesDir = config.instancesDir?.trim() || process.env.DSH_GAME_INSTANCES_DIR || defaultBase;

  let pluginSettings: PluginSettings = loadPluginSettings(settingsFile, fallbackInstancesDir);
  let instancesDir = pluginSettings.instancesDir;

  const recentLogs: RecentLogEntry[] = [];
  const createRuntime = (dir: string) =>
    new MinecraftRuntime(dir, {
      onLog: (instanceId, line, level) => {
        recentLogs.push({ at: new Date().toISOString(), instanceId, level, line });
        if (recentLogs.length > 500) recentLogs.splice(0, recentLogs.length - 500);
      },
    });
  let runtime = createRuntime(instancesDir);

  let cachedCheckerVersion = readLivePluginVersion();
  let cachedUpdateChecker = new GitHubUpdateChecker({ currentVersion: cachedCheckerVersion });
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
  }

  // 插件卸载或 DSH 关闭时，优雅发送 stop 停止所有运行中的游戏服务端
  ctx.effect(() => () => runtime.dispose(), "dsh-ai-game-server:runtime-dispose");

  // 1. 注册专属 Agent 预设模式（「游戏服务器运维」）
  registerAgentPreset(ctx);

  // 2. 注册 11 个原生工具与 EULA / 原生审批门禁
  registerNativeTools(ctx, {
    getRuntime: () => runtime,
    getInstancesDir: () => instancesDir,
    getUpdateChecker,
  });

  // 3. 在 DSH 同源 WebServer 上挂载控制面板、设置与热更新 API
  registerWebRoutes(ctx, {
    pluginName: name,
    settingsFile,
    recentLogs,
    readLivePluginVersion,
    getSettings: () => pluginSettings,
    updateSettings: (next) => {
      const dirChanged = next.instancesDir !== pluginSettings.instancesDir;
      pluginSettings = next;
      if (dirChanged) {
        instancesDir = next.instancesDir;
        runtime = createRuntime(instancesDir);
      }
    },
    getRuntime: () => runtime,
    getInstancesDir: () => instancesDir,
    getUpdateChecker,
    getPluginManager: () => pluginManagerRef,
  });
}

export default { name, inject, apply };
