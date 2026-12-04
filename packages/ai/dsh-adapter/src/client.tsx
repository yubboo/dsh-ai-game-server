import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";

interface CoreInfo {
  id: string;
  name: string;
  category: string;
  description: string;
  implemented: boolean;
}

interface InstanceInfo {
  instanceId: string;
  core: string;
  category: string;
  minecraftVersion: string;
  port: number;
  state: string;
  minimumJava: number;
}

interface LogRow {
  at: string;
  instanceId: string;
  level: string;
  line: string;
}

interface UpdateStatus {
  currentVersion: string;
  latestVersion: string | null;
  latestCommit?: string;
  latestCommitMessage?: string;
  canSelfUpdate?: boolean;
  updateAvailable: boolean;
  checkedAt: string;
  source: "github-release" | "github-main" | "error";
  repoUrl: string;
  releaseUrl: string;
  installSpec: string;
  releaseNotes?: string;
  error?: string;
}

interface StateReply {
  pluginVersion?: string;
  instancesDir: string;
  cores: CoreInfo[];
  instances: InstanceInfo[];
  logs: LogRow[];
}

const OWN_PACKAGE_NAMES = new Set(["dsh-ai-game-server", "@dsh-ai-game-server/dsh-adapter"]);

function isOwnBundleSubject(subject: unknown): boolean {
  if (!subject || typeof subject !== "object") return false;
  const s = subject as { kind?: string; pkg?: { name?: string }; id?: string };
  if (s.kind === "bundle" && s.pkg?.name && OWN_PACKAGE_NAMES.has(s.pkg.name)) return true;
  if (s.kind === "row" && s.pkg?.name && OWN_PACKAGE_NAMES.has(s.pkg.name)) return true;
  return false;
}

function getSubjectVersion(subject: unknown): string | undefined {
  if (!subject || typeof subject !== "object") return undefined;
  const s = subject as { pkg?: { version?: string } };
  const v = s.pkg?.version?.trim().replace(/^v/i, "");
  return v || undefined;
}

function compareSemverClient(a: string, b: string): number {
  const parse = (v: string) =>
    v
      .trim()
      .replace(/^v/i, "")
      .split("-", 1)[0]!
      .split(".")
      .map((n) => Number.parseInt(n, 10) || 0);
  const pa = parse(a);
  const pb = parse(b);
  for (let i = 0; i < 3; i += 1) {
    const da = pa[i] ?? 0;
    const db = pb[i] ?? 0;
    if (da !== db) return da > db ? 1 : -1;
  }
  return 0;
}

function resolveEffectiveStatus(status: UpdateStatus | null, subject: unknown): UpdateStatus | null {
  if (!status) return null;
  const subjectVer = getSubjectVersion(subject);
  if (!subjectVer || !status.latestVersion) return status;
  return {
    ...status,
    currentVersion: subjectVer,
    updateAvailable: compareSemverClient(status.latestVersion, subjectVer) > 0,
  };
}

function usePluginUpdateStatus() {
  const [status, setStatus] = useState<UpdateStatus | null>(null);
  const [checking, setChecking] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [updateMsg, setUpdateMsg] = useState("");

  const check = useCallback(async (force = false) => {
    setChecking(true);
    try {
      const res = await fetch(`/api/dsh-game-server/update-check${force ? "?force=1" : ""}`);
      if (!res.ok) {
        setStatus({
          currentVersion: "unknown",
          latestVersion: null,
          updateAvailable: false,
          checkedAt: new Date().toISOString(),
          source: "error",
          repoUrl: "https://github.com/yubboo/dsh-ai-game-server",
          releaseUrl: "https://github.com/yubboo/dsh-ai-game-server",
          installSpec: "https://github.com/yubboo/dsh-ai-game-server",
          error: `更新检查接口返回 HTTP ${res.status}`,
        });
        return;
      }
      const data = (await res.json()) as UpdateStatus;
      setStatus(data);
    } catch (err) {
      setStatus({
        currentVersion: "unknown",
        latestVersion: null,
        updateAvailable: false,
        checkedAt: new Date().toISOString(),
        source: "error",
        repoUrl: "https://github.com/yubboo/dsh-ai-game-server",
        releaseUrl: "https://github.com/yubboo/dsh-ai-game-server",
        installSpec: "https://github.com/yubboo/dsh-ai-game-server",
        error: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setChecking(false);
    }
  }, []);

  const triggerUpdate = useCallback(async () => {
    setUpdating(true);
    setUpdateMsg("");
    try {
      const res = await fetch("/api/dsh-game-server/self-update", { method: "POST" });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; targetVersion?: string; error?: string };
      if (!res.ok || !data.ok) {
        setUpdateMsg(`更新失败：${data.error ?? `HTTP ${res.status}`}`);
        return;
      }
      setUpdateMsg(`✔ 已触发更新到 v${data.targetVersion ?? ""}，若界面未自动重载请刷新或重启 DSH。`);
    } catch (err) {
      setUpdateMsg(`更新失败：${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setUpdating(false);
    }
  }, []);

  useEffect(() => {
    void check(false);
  }, [check]);

  return { status, checking, updating, updateMsg, check, triggerUpdate };
}

const CATEGORY_ZH: Record<string, string> = {
  vanilla: "原版端",
  plugin: "插件端",
  modded: "模组端",
  hybrid: "混合端",
  proxy: "群组端",
};

const PANEL_STYLE_ID = "dsh-ai-game-server/panel.css";
const PANEL_CSS = `
.dgs-wrap {
  display: flex;
  flex-direction: column;
  gap: 12px;
  height: 100%;
  overflow-y: auto;
  padding: 14px;
  color: var(--dsw-alias-label-primary, #e6edf5);
  font-size: 13px;
  box-sizing: border-box;
}
.dgs-card {
  background: var(--dsw-alias-bg-layer-1, rgba(128,128,128,0.08));
  border: 1px solid var(--dsw-alias-border-l3, rgba(128,128,128,0.22));
  border-radius: 10px;
  padding: 12px;
}
.dgs-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}
.dgs-title { font-weight: 600; font-size: 14px; margin: 0; }
.dgs-muted { color: var(--dsw-alias-label-secondary, #8fa0b5); font-size: 12px; }
.dgs-row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.dgs-btn {
  padding: 5px 10px;
  border-radius: 6px;
  border: 1px solid var(--dsw-alias-border-l3, rgba(128,128,128,0.3));
  background: transparent;
  color: inherit;
  cursor: pointer;
  font-size: 12px;
}
.dgs-btn:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.16));
}
.dgs-btn:disabled { opacity: 0.5; cursor: not-allowed; }
.dgs-input {
  padding: 6px 8px;
  border-radius: 6px;
  border: 1px solid var(--dsw-alias-border-l3, rgba(128,128,128,0.3));
  background: transparent;
  color: inherit;
  font-size: 12px;
  width: 100%;
  box-sizing: border-box;
}
.dgs-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; margin-bottom: 8px; }
.dgs-chip {
  padding: 4px 8px;
  border-radius: 999px;
  font-size: 11px;
  border: 1px solid var(--dsw-alias-border-l3, rgba(128,128,128,0.28));
}
.dgs-chip.ready { border-color: #22c55e; }
.dgs-chip.planned { opacity: 0.6; }
.dgs-banner { padding: 8px 10px; border-radius: 8px; font-size: 12px; }
.dgs-banner.ok { background: rgba(34,197,94,0.14); border: 1px solid rgba(34,197,94,0.45); }
.dgs-banner.err { background: rgba(239,68,68,0.14); border: 1px solid rgba(239,68,68,0.45); }
.dgs-log {
  margin: 0;
  padding: 8px;
  border-radius: 8px;
  background: rgba(0,0,0,0.22);
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 11px;
  max-height: 200px;
  overflow: auto;
  white-space: pre-wrap;
  word-break: break-word;
}
`;

function ensurePanelCss(): void {
  if (typeof document === "undefined") return;
  if (document.querySelector(`style[data-plugin-css="${PANEL_STYLE_ID}"]`)) return;
  const style = document.createElement("style");
  style.dataset.plugin = "dsh-ai-game-server";
  style.dataset.pluginCss = PANEL_STYLE_ID;
  style.textContent = PANEL_CSS;
  document.head.appendChild(style);
}

function ServerGlyph({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <rect x="3" y="3.5" width="14" height="5" rx="1.4" stroke="currentColor" strokeWidth="1.4" />
      <rect x="3" y="11.5" width="14" height="5" rx="1.4" stroke="currentColor" strokeWidth="1.4" />
      <circle cx="6.5" cy="6" r="0.9" fill="currentColor" />
      <circle cx="6.5" cy="14" r="0.9" fill="currentColor" />
    </svg>
  );
}

function GameServerPanel() {
  ensurePanelCss();
  const [state, setState] = useState<StateReply | null>(null);
  const [instanceId, setInstanceId] = useState("survival-main");
  const [core, setCore] = useState("paper");
  const [version, setVersion] = useState("1.21.4");
  const [port, setPort] = useState(25565);
  const [maxRamMb, setMaxRamMb] = useState(4096);
  const [eulaAccepted, setEulaAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [selectedLogs, setSelectedLogs] = useState<string[]>([]);
  const { status: updateStatus, checking: checkingUpdate, check: checkUpdate } = usePluginUpdateStatus();

  const loadState = useCallback(async () => {
    try {
      const res = await fetch("/api/dsh-game-server/state");
      const data = (await res.json()) as StateReply & { error?: string };
      if (!res.ok) throw new Error(data.error ?? "读取状态失败");
      setState(data);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  useEffect(() => {
    void loadState();
    const timer = setInterval(() => void loadState(), 5000);
    return () => clearInterval(timer);
  }, [loadState]);

  const callApi = async (path: string, init?: RequestInit) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/dsh-game-server${path}`, {
        headers: { "Content-Type": "application/json" },
        ...init,
      });
      const data = (await res.json()) as Record<string, unknown>;
      if (!res.ok) throw new Error(String(data.error ?? `HTTP ${res.status}`));
      await loadState();
      return data;
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      return null;
    } finally {
      setBusy(false);
    }
  };

  const handleCheckEnv = async () => {
    const res = await callApi("/env-check", {
      method: "POST",
      body: JSON.stringify({ core, minecraftVersion: version }),
    });
    if (res) {
      setNotice(
        res.compatible
          ? `Java ${String(res.javaMajor)} 满足 ${core} ${version} 要求（最低 Java ${String(res.requiredJava)}）`
          : `Java 不兼容：当前 ${String(res.javaMajor ?? "未安装")}，需要 Java ${String(res.requiredJava)}+`,
      );
    }
  };

  const handleCreate = async (event: FormEvent) => {
    event.preventDefault();
    if (!eulaAccepted) {
      setError("创建 Minecraft 实例前必须先明确勾选同意 Mojang EULA");
      return;
    }
    const res = await callApi("/instances", {
      method: "POST",
      body: JSON.stringify({
        instanceId: instanceId.trim(),
        core,
        minecraftVersion: version.trim(),
        port,
        minRamMb: Math.min(1024, maxRamMb),
        maxRamMb,
        eulaAccepted: true,
      }),
    });
    if (res) setNotice(`实例 ${instanceId} 创建成功！`);
  };

  const handleInstanceAction = async (id: string, action: "start" | "stop" | "health" | "logs") => {
    const method = action === "start" || action === "stop" ? "POST" : "GET";
    const res = await callApi(`/instances/${encodeURIComponent(id)}/${action}`, { method });
    if (!res) return;
    if (action === "logs" && Array.isArray(res.lines)) {
      setSelectedLogs(res.lines as string[]);
      setNotice(`已读取 ${id} 最近 ${res.lines.length} 行日志`);
    } else if (typeof res.message === "string") {
      setNotice(`${id}: ${res.message}`);
    } else {
      setNotice(`${id} ${action} 完成`);
    }
  };

  return (
    <div className="dgs-wrap">
      <div className="dgs-card">
        <div className="dgs-head">
          <h3 className="dgs-title">
            游戏服务器控制面板{state?.pluginVersion ? ` v${state.pluginVersion}` : ""}
          </h3>
          <div className="dgs-row">
            <button type="button" className="dgs-btn" onClick={() => void checkUpdate(true)} disabled={checkingUpdate}>
              {checkingUpdate ? "检查中..." : "检查更新"}
            </button>
            <button type="button" className="dgs-btn" onClick={() => void loadState()} disabled={busy}>
              刷新
            </button>
          </div>
        </div>
        <div className="dgs-muted">
          本地存储目录：{state?.instancesDir ?? "加载中..."} · 直接在左侧对话让大肥鱼查环境、开服、读日志排障
        </div>
        {updateStatus?.updateAvailable && updateStatus.latestVersion && (
          <div className="dgs-banner ok" style={{ marginTop: 8 }}>
            发现新版本 <strong>v{updateStatus.latestVersion}</strong>（当前 v{updateStatus.currentVersion}）·{" "}
            <a href={updateStatus.releaseUrl} target="_blank" rel="noreferrer">
              查看 GitHub 更新
            </a>
          </div>
        )}
      </div>

      {error && <div className="dgs-banner err">{error}</div>}
      {notice && <div className="dgs-banner ok">{notice}</div>}

      <div className="dgs-card">
        <div className="dgs-head">
          <h3 className="dgs-title">Minecraft 五大类核心</h3>
        </div>
        <div className="dgs-row">
          {(state?.cores ?? []).map((item) => (
            <span key={item.id} className={item.implemented ? "dgs-chip ready" : "dgs-chip planned"}>
              {item.name} · {CATEGORY_ZH[item.category] ?? item.category}
              {item.implemented ? " ✔" : " (计划)"}
            </span>
          ))}
        </div>
      </div>

      <div className="dgs-card">
        <div className="dgs-head">
          <h3 className="dgs-title">创建本地实例</h3>
          <button type="button" className="dgs-btn" onClick={() => void handleCheckEnv()} disabled={busy}>
            检测 Java 环境
          </button>
        </div>
        <form onSubmit={handleCreate}>
          <div className="dgs-grid">
            <label>
              <div className="dgs-muted">核心</div>
              <select className="dgs-input" value={core} onChange={(e) => setCore(e.target.value)}>
                <option value="paper">Paper（插件端 · 已实测）</option>
              </select>
            </label>
            <label>
              <div className="dgs-muted">实例 ID</div>
              <input className="dgs-input" value={instanceId} onChange={(e) => setInstanceId(e.target.value)} required />
            </label>
            <label>
              <div className="dgs-muted">MC 版本</div>
              <input className="dgs-input" value={version} onChange={(e) => setVersion(e.target.value)} required />
            </label>
            <label>
              <div className="dgs-muted">端口 / 最大内存(MB)</div>
              <div className="dgs-row">
                <input
                  className="dgs-input"
                  style={{ width: "46%" }}
                  type="number"
                  value={port}
                  onChange={(e) => setPort(Number(e.target.value))}
                />
                <input
                  className="dgs-input"
                  style={{ width: "46%" }}
                  type="number"
                  value={maxRamMb}
                  onChange={(e) => setMaxRamMb(Number(e.target.value))}
                />
              </div>
            </label>
          </div>
          <label className="dgs-row" style={{ marginBottom: 8 }}>
            <input type="checkbox" checked={eulaAccepted} onChange={(e) => setEulaAccepted(e.target.checked)} />
            <span className="dgs-muted">
              我已同意{" "}
              <a href="https://aka.ms/MinecraftEULA" target="_blank" rel="noreferrer">
                Mojang EULA
              </a>
            </span>
          </label>
          <button type="submit" className="dgs-btn" disabled={busy}>
            创建实例（SHA-256 校验）
          </button>
        </form>
      </div>

      <div className="dgs-card">
        <div className="dgs-head">
          <h3 className="dgs-title">本地实例列表（{state?.instances.length ?? 0}）</h3>
        </div>
        {!state || state.instances.length === 0 ? (
          <div className="dgs-muted">暂无本地实例。你可以在上方创建，或直接对大肥鱼说“帮我建一个 Paper 服”。</div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {state.instances.map((inst) => (
              <div key={inst.instanceId} className="dgs-card" style={{ padding: 10 }}>
                <div className="dgs-head" style={{ marginBottom: 6 }}>
                  <strong>
                    {inst.instanceId} ({inst.core} {inst.minecraftVersion})
                  </strong>
                  <span className="dgs-chip">{inst.state}</span>
                </div>
                <div className="dgs-row">
                  <button type="button" className="dgs-btn" disabled={busy} onClick={() => void handleInstanceAction(inst.instanceId, "start")}>
                    启动
                  </button>
                  <button type="button" className="dgs-btn" disabled={busy} onClick={() => void handleInstanceAction(inst.instanceId, "stop")}>
                    优雅停服
                  </button>
                  <button type="button" className="dgs-btn" disabled={busy} onClick={() => void handleInstanceAction(inst.instanceId, "health")}>
                    健康检查
                  </button>
                  <button type="button" className="dgs-btn" disabled={busy} onClick={() => void handleInstanceAction(inst.instanceId, "logs")}>
                    查日志
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="dgs-card">
        <div className="dgs-head">
          <h3 className="dgs-title">服务端日志</h3>
        </div>
        <pre className="dgs-log">
          {selectedLogs.length > 0
            ? selectedLogs.join("\n")
            : (state?.logs ?? []).length > 0
              ? state!.logs.map((l) => `[${l.at.slice(11, 19)}] [${l.instanceId}] ${l.line}`).join("\n")
              : "暂无日志输出。"}
        </pre>
      </div>
    </div>
  );
}

function PluginDetailUpdateBadge({ subject }: { subject?: unknown }) {
  ensurePanelCss();
  const { status: rawStatus } = usePluginUpdateStatus();
  const status = resolveEffectiveStatus(rawStatus, subject);
  if (!isOwnBundleSubject(subject) || !status?.updateAvailable || !status.latestVersion) {
    return null;
  }
  return (
    <span className="dgs-chip ready" style={{ marginLeft: 8 }}>
      可更新到 v{status.latestVersion}
    </span>
  );
}

function PluginDetailUpdateAction({ subject }: { subject?: unknown }) {
  ensurePanelCss();
  const { status: rawStatus, updating, triggerUpdate } = usePluginUpdateStatus();
  const status = resolveEffectiveStatus(rawStatus, subject);
  if (!isOwnBundleSubject(subject) || !status?.updateAvailable || !status.latestVersion || !status.canSelfUpdate) {
    return null;
  }
  return (
    <button
      type="button"
      className="dgs-btn primary"
      disabled={updating}
      onClick={() => void triggerUpdate()}
      style={{ marginRight: 8 }}
    >
      {updating ? "更新中..." : `更新到 v${status.latestVersion}`}
    </button>
  );
}

function PluginDetailVersionSection({ subject }: { subject?: unknown }) {
  ensurePanelCss();
  const { status: rawStatus, checking, updating, updateMsg, check, triggerUpdate } = usePluginUpdateStatus();
  const status = resolveEffectiveStatus(rawStatus, subject);
  const [copied, setCopied] = useState(false);

  if (!isOwnBundleSubject(subject)) return null;

  const hhmm = status?.checkedAt ? status.checkedAt.slice(11, 16) : "--:--";
  const copyInstallUrl = async () => {
    if (!status?.installSpec) return;
    try {
      await navigator.clipboard.writeText(status.installSpec);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  return (
    <div style={{ marginTop: 16 }}>
      <div className="dgs-head" style={{ marginBottom: 8 }}>
        <span style={{ fontWeight: 600, fontSize: 13 }}>版本（GitHub 自动检查）</span>
        <button type="button" className="dgs-btn" disabled={checking} onClick={() => void check(true)}>
          {checking ? "检查中..." : "重新检查"}
        </button>
      </div>
      <div className="dgs-card">
        {!status ? (
          <div className="dgs-muted">正在检查 GitHub 最新版本...</div>
        ) : status.source === "error" ? (
          <div className="dgs-muted">
            检查失败：{status.error ?? "无法连接 GitHub"}（当前版本 v{status.currentVersion}）
          </div>
        ) : status.updateAvailable && status.latestVersion ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <div className="dgs-head" style={{ marginBottom: 0 }}>
              <div>
                <strong>可更新到 v{status.latestVersion}</strong>
                <div className="dgs-muted">
                  当前已安装 v{status.currentVersion} · 检查于 {hhmm} · 来源 GitHub
                  {status.latestCommit ? ` · 最新推送 ${status.latestCommit}${status.latestCommitMessage ? ` (${status.latestCommitMessage})` : ""}` : ""}
                </div>
              </div>
              <div className="dgs-row">
                {status.canSelfUpdate ? (
                  <button
                    type="button"
                    className="dgs-btn primary"
                    disabled={updating}
                    onClick={() => void triggerUpdate()}
                  >
                    {updating ? "更新中..." : `一键更新到 v${status.latestVersion}`}
                  </button>
                ) : null}
                <button type="button" className="dgs-btn" onClick={() => void copyInstallUrl()}>
                  {copied ? "已复制地址" : "复制安装地址"}
                </button>
                <a className="dgs-btn" href={status.releaseUrl} target="_blank" rel="noreferrer" style={{ textDecoration: "none" }}>
                  查看更新
                </a>
              </div>
            </div>
            {updateMsg ? <div className="dgs-muted" style={{ color: updateMsg.startsWith("✔") ? "#22c55e" : "#f59e0b" }}>{updateMsg}</div> : null}
            <div className="dgs-muted">
              {status.canSelfUpdate
                ? "点击「一键更新」将通过 DSH pluginManager 自动拉取 GitHub 最新版本；如遇异常也可卸载后粘贴仓库地址重装。"
                : `更新方式：点击右上角「卸载」后，在「添加插件」中粘贴 ${status.installSpec} 即可升级到最新版本。`}
            </div>
          </div>
        ) : (
          <div className="dgs-head" style={{ marginBottom: 0 }}>
            <div>
              <strong style={{ color: "#22c55e" }}>✔ 已是最新版本（v{status.currentVersion}）</strong>
              <div className="dgs-muted">
                上次检查于 {hhmm} · 来源 GitHub ({status.source === "github-release" ? "Release" : "main 分支"}
                {status.latestVersion ? ` v${status.latestVersion}` : ""})
                {status.latestCommit ? ` · 最新推送 ${status.latestCommit}${status.latestCommitMessage ? ` (${status.latestCommitMessage})` : ""}` : ""}
              </div>
            </div>
            <a className="dgs-btn" href={status.repoUrl} target="_blank" rel="noreferrer" style={{ textDecoration: "none" }}>
              查看仓库
            </a>
          </div>
        )}
      </div>
    </div>
  );
}

interface ClientContext {
  sidebarRight?: {
    openTab?: (kind: string, options?: Record<string, unknown>) => void;
    commandTarget?: (el: unknown) => unknown;
    openTabFromTarget?: (kind: string, target: unknown) => void;
  };
  sidebarRightTabs: {
    register: (def: {
      id: string;
      kind: string;
      priority?: "extension" | "builtin" | "fallback";
      title: (address?: string) => string;
      guide?: Array<{
        id: string;
        order: number;
        title: () => string;
        description?: () => string;
        icon?: typeof ServerGlyph;
      }>;
    }) => () => void;
  };
  slots: {
    inject: (name: string, factory: () => () => void) => () => void;
    register: (
      meta: { name: string; key?: string; id?: string },
      component: (...args: any[]) => any,
    ) => () => void;
  };
  effect: (cb: () => void | (() => void), label?: string) => void;
}

export const name = "dsh-ai-game-server-client";
export const inject = ["sidebarRightTabs", "slots"];

export function apply(ctx: ClientContext): void {
  const PLUGIN_ID = "dsh-ai-game-server";
  ctx.effect(
    () =>
      ctx.sidebarRightTabs.register({
        id: PLUGIN_ID,
        kind: "game-server",
        priority: "extension",
        title: () => "游戏服务器",
        guide: [
          {
            id: "game-server",
            order: 45,
            title: () => "游戏服务器",
            description: () => "管理 Minecraft 多核心服务端、环境检测与实时日志",
            icon: ServerGlyph,
          },
        ],
      }),
    "dsh-ai-game-server:tab-type",
  );

  ctx.effect(
    () =>
      ctx.slots.inject("sidebar.right.pane.tab", () =>
        ctx.slots.register(
          {
            name: "sidebar.right.pane.tab",
            key: PLUGIN_ID,
          },
          GameServerPanel,
        ),
      ),
    "dsh-ai-game-server:tab-body",
  );

  // 在 DSH 插件详情页注入 GitHub 自动版本检查卡片与更新标签
  ctx.effect(
    () =>
      ctx.slots.inject("plugins.detail.badge", () =>
        ctx.slots.register(
          {
            name: "plugins.detail.badge",
            id: "dsh-ai-game-server-update-badge",
          },
          PluginDetailUpdateBadge,
        ),
      ),
    "dsh-ai-game-server:detail-badge",
  );

  ctx.effect(
    () =>
      ctx.slots.inject("plugins.detail.actions", () =>
        ctx.slots.register(
          {
            name: "plugins.detail.actions",
            id: "dsh-ai-game-server-update-action",
          },
          PluginDetailUpdateAction,
        ),
      ),
    "dsh-ai-game-server:detail-actions",
  );

  ctx.effect(
    () =>
      ctx.slots.inject("plugins.detail.section", () =>
        ctx.slots.register(
          {
            name: "plugins.detail.section",
            id: "dsh-ai-game-server-version-section",
          },
          PluginDetailVersionSection,
        ),
      ),
    "dsh-ai-game-server:detail-section",
  );
}

export default { name, inject, apply };
