import type { IncomingMessage, ServerResponse } from "node:http";
import type { MinecraftRuntime } from "@dsh-ai-game-server/minecraft";
import type { GitHubUpdateChecker } from "../update-checker.js";
import { pluginSettingsSchema, savePluginSettings, type PluginSettings } from "./settings-store.js";
import { createInstanceSchema, type DshContext, type DshPluginManager, type RecentLogEntry } from "./types.js";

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

export interface WebRoutesDeps {
  pluginName: string;
  settingsFile: string;
  recentLogs: RecentLogEntry[];
  readLivePluginVersion: () => string;
  getSettings: () => PluginSettings;
  updateSettings: (next: PluginSettings) => void;
  getRuntime: () => MinecraftRuntime;
  getInstancesDir: () => string;
  getUpdateChecker: () => GitHubUpdateChecker;
  getPluginManager: () => DshPluginManager | undefined;
}

export function registerWebRoutes(ctx: DshContext, deps: WebRoutesDeps): void {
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
            const runtime = deps.getRuntime();
            try {
              if (req.method === "GET" && subPath === "/state") {
                const instances = await runtime.listInstances();
                sendJson(res, 200, {
                  pluginVersion: deps.readLivePluginVersion(),
                  instancesDir: deps.getInstancesDir(),
                  settings: deps.getSettings(),
                  cores: runtime.listCores(true),
                  instances,
                  logs: deps.recentLogs.slice(-100),
                });
                return;
              }
              if (req.method === "GET" && subPath === "/settings") {
                sendJson(res, 200, {
                  settings: deps.getSettings(),
                  settingsFile: deps.settingsFile,
                  pluginVersion: deps.readLivePluginVersion(),
                });
                return;
              }
              if (req.method === "POST" && subPath === "/settings") {
                const body = await readJsonBody(req);
                const current = deps.getSettings();
                const merged = pluginSettingsSchema.parse({
                  ...current,
                  ...body,
                  instancesDir:
                    typeof body.instancesDir === "string" && body.instancesDir.trim()
                      ? body.instancesDir.trim()
                      : current.instancesDir,
                });
                savePluginSettings(deps.settingsFile, merged);
                deps.updateSettings(merged);
                sendJson(res, 200, {
                  ok: true,
                  settings: merged,
                  settingsFile: deps.settingsFile,
                });
                return;
              }
              if (req.method === "GET" && subPath === "/update-check") {
                const force = url.searchParams.get("force") === "1" || url.searchParams.get("force") === "true";
                const status = await deps.getUpdateChecker().check(force);
                sendJson(res, 200, {
                  ...status,
                  canSelfUpdate: typeof deps.getPluginManager()?.updateBundle === "function",
                });
                return;
              }
              if (req.method === "POST" && subPath === "/self-update") {
                const pm = deps.getPluginManager();
                if (typeof pm?.updateBundle !== "function") {
                  sendJson(res, 501, {
                    ok: false,
                    error: "当前 DSH 环境未暴露 pluginManager.updateBundle，请点击右上角「卸载」后重新安装。",
                  });
                  return;
                }
                const status = await deps.getUpdateChecker().check(true);
                if (!status.latestVersion) {
                  sendJson(res, 400, { ok: false, error: status.error ?? "未检测到可用版本号" });
                  return;
                }
                const spec = status.latestCommitFull
                  ? `github:yubboo/dsh-ai-game-server#${status.latestCommitFull}`
                  : "github:yubboo/dsh-ai-game-server";
                const result = await pm.updateBundle(deps.pluginName, status.latestVersion, { spec });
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
