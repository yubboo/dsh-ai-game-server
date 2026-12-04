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

interface PluginSettings {
  instancesDir: string;
  defaultCore: string;
  defaultMinecraftVersion: string;
  defaultPort: number;
  defaultMinRamMb: number;
  defaultMaxRamMb: number;
  requireApproval: boolean;
  autoCheckUpdate: boolean;
}

interface StateReply {
  pluginVersion?: string;
  instancesDir: string;
  settings?: PluginSettings;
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
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        targetVersion?: string;
        application?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setUpdateMsg(`更新失败：${data.error ?? `HTTP ${res.status}`}`);
        return;
      }
      if (data.application === "restart-required") {
        setUpdateMsg(`✔ 已安装 v${data.targetVersion ?? ""}，当前环境未开启 HMR，请重启 DSH 生效。`);
      } else {
        setUpdateMsg(`✔ 已热更新到 v${data.targetVersion ?? ""}，正在自动刷新界面（无需重启 DSH）...`);
        setTimeout(() => {
          if (typeof window !== "undefined") window.location.reload();
        }, 800);
      }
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
.dgs-btn.primary {
  background: rgba(59,130,246,0.22);
  border-color: rgba(59,130,246,0.55);
}
.dgs-btn.primary:hover:not(:disabled) {
  background: rgba(59,130,246,0.34);
}
.dgs-btn:disabled { opacity: 0.5; cursor: not-allowed; }
.dgs-workbench {
  max-width: 1120px;
  margin: 0 auto;
  padding: 24px 28px 36px;
  height: 100%;
  overflow-y: auto;
  box-sizing: border-box;
  color: var(--dsw-alias-label-primary, #e6edf5);
  font-size: 13px;
}
.dgs-wb-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.25fr) minmax(300px, 0.95fr);
  gap: 16px;
  align-items: start;
}
@media (max-width: 860px) {
  .dgs-wb-grid { grid-template-columns: 1fr; }
}
.dgs-settings {
  display: flex;
  flex-direction: column;
  gap: 14px;
  color: var(--dsw-alias-label-primary, #e6edf5);
  font-size: 13px;
}
.dgs-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.dgs-label {
  font-size: 12px;
  color: var(--dsw-alias-label-secondary, #8fa0b5);
}
.dgs-ws-trigger {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--dsw-alias-label-secondary, #8fa0b5);
  cursor: pointer;
}
.dgs-ws-trigger:hover,
.dgs-ws-trigger.active {
  background: var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.18));
  color: var(--dsw-alias-label-primary, #e6edf5);
}
.dgs-subnav-drawer {
  position: fixed;
  top: 44px;
  left: 260px;
  bottom: 12px;
  width: 244px;
  z-index: 60;
  display: flex;
  flex-direction: column;
  background: var(--dsw-alias-bg-layer-1, #181a1f);
  border: 1px solid var(--dsw-alias-border-l3, rgba(128,128,128,0.26));
  border-radius: 12px;
  box-shadow: 0 12px 32px rgba(0,0,0,0.42);
  color: var(--dsw-alias-label-primary, #e6edf5);
  overflow: hidden;
  font-size: 13px;
}
.dgs-subnav-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 14px;
  border-bottom: 1px solid var(--dsw-alias-border-l3, rgba(128,128,128,0.18));
}
.dgs-subnav-body {
  flex: 1;
  overflow-y: auto;
  padding: 10px 8px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.dgs-subnav-group-title {
  padding: 0 8px 4px;
  font-size: 11px;
  font-weight: 600;
  color: var(--dsw-alias-label-secondary, #8fa0b5);
  letter-spacing: 0.03em;
}
.dgs-subnav-item {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 7px 10px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: inherit;
  cursor: pointer;
  font-size: 12.5px;
  text-align: left;
}
.dgs-subnav-item:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.16));
}
.dgs-subnav-item.active {
  background: rgba(59,130,246,0.18);
  color: #93c5fd;
}
.dgs-subnav-tag {
  font-size: 10px;
  padding: 1px 6px;
  border-radius: 999px;
  border: 1px solid var(--dsw-alias-border-l3, rgba(128,128,128,0.28));
  color: var(--dsw-alias-label-secondary, #8fa0b5);
}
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

function SubnavMenuGlyph({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <rect x="2.5" y="3.5" width="15" height="13" rx="2.2" stroke="currentColor" strokeWidth="1.4" />
      <path d="M7.5 3.5V16.5" stroke="currentColor" strokeWidth="1.4" />
      <path d="M10.5 7.5H14.5M10.5 10.5H14.5M10.5 13.5H13" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

interface DirectoryMenuItem {
  id: string;
  label: string;
  badge?: string;
  action: "workbench" | "planned";
  section?: string;
}

interface DirectoryMenuGroup {
  title: string;
  items: DirectoryMenuItem[];
}

const SECONDARY_MENU_DIRECTORY: DirectoryMenuGroup[] = [
  {
    title: "服务端管理",
    items: [
      { id: "instances", label: "实例总览", action: "workbench", section: "instances" },
      { id: "create", label: "快速建服（Paper / 多核心）", action: "workbench", section: "create" },
      { id: "env-check", label: "Java 与环境检测", action: "workbench", section: "env-check" },
    ],
  },
  {
    title: "运维与排障",
    items: [
      { id: "logs", label: "实时控制台日志", action: "workbench", section: "logs" },
      { id: "configs", label: "配置文件沙箱管理", badge: "规划中", action: "planned" },
      { id: "crash", label: "崩溃报告分析", badge: "规划中", action: "planned" },
    ],
  },
  {
    title: "生态与扩展",
    items: [
      { id: "plugins-mods", label: "插件与模组中心", badge: "规划中", action: "planned" },
      { id: "snapshots", label: "实例快照与回滚", badge: "规划中", action: "planned" },
    ],
  },
];

let sharedLayoutSelectPanel: ((panelId: string) => void) | undefined;

function WorkspaceSecondaryMenuAction() {
  ensurePanelCss();
  const [open, setOpen] = useState(false);
  const [activeId, setActiveId] = useState("instances");
  const [hint, setHint] = useState("");

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  const onSelectItem = (item: DirectoryMenuItem) => {
    setActiveId(item.id);
    if (item.action === "planned") {
      setHint(`「${item.label}」已预留目录入口，将在后续版本接入。`);
      return;
    }
    setHint("");
    try {
      sharedLayoutSelectPanel?.("dsh-ai-game-server");
    } catch {
      // Ignore if layout panel switcher is unavailable in current view.
    }
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("dgs:navigate", { detail: { section: item.section ?? item.id } }));
    }
    setOpen(false);
  };

  return (
    <>
      <button
        type="button"
        className={`dgs-ws-trigger${open ? " active" : ""}`}
        title="左二会话菜单目录（游戏服务器）"
        aria-label="左二会话菜单目录"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <SubnavMenuGlyph />
      </button>
      {open ? (
        <aside className="dgs-subnav-drawer" aria-label="左二菜单目录">
          <div className="dgs-subnav-head">
            <div className="dgs-row" style={{ gap: 6 }}>
              <ServerGlyph size={16} />
              <strong style={{ fontSize: 13 }}>功能菜单目录</strong>
            </div>
            <button type="button" className="dgs-ws-trigger" title="收起目录 (Esc)" onClick={() => setOpen(false)}>
              ✕
            </button>
          </div>
          <div className="dgs-subnav-body">
            {SECONDARY_MENU_DIRECTORY.map((group) => (
              <div key={group.title}>
                <div className="dgs-subnav-group-title">{group.title}</div>
                <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                  {group.items.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className={`dgs-subnav-item${activeId === item.id ? " active" : ""}`}
                      onClick={() => onSelectItem(item)}
                    >
                      <span>{item.label}</span>
                      {item.badge ? <span className="dgs-subnav-tag">{item.badge}</span> : null}
                    </button>
                  ))}
                </div>
              </div>
            ))}
            {hint ? (
              <div className="dgs-muted" style={{ padding: "6px 8px", borderTop: "1px solid rgba(128,128,128,0.18)" }}>
                {hint}
              </div>
            ) : null}
          </div>
        </aside>
      ) : null}
    </>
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
  const { status: rawStatus, updating, updateMsg, triggerUpdate } = usePluginUpdateStatus();
  const status = resolveEffectiveStatus(rawStatus, subject);
  if (!isOwnBundleSubject(subject) || !status?.updateAvailable || !status.latestVersion || !status.canSelfUpdate) {
    return null;
  }
  return (
    <span className="dgs-row" style={{ marginRight: 8 }}>
      <button
        type="button"
        className="dgs-btn primary"
        disabled={updating}
        onClick={() => void triggerUpdate()}
      >
        {updating ? "更新中..." : `更新到 v${status.latestVersion}`}
      </button>
      {updateMsg ? (
        <span className="dgs-muted" style={{ color: updateMsg.startsWith("✔") ? "#22c55e" : "#f59e0b" }}>
          {updateMsg}
        </span>
      ) : null}
    </span>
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

function GameServerWorkbenchPage() {
  ensurePanelCss();
  return (
    <div className="dgs-workbench">
      <div className="dgs-head" style={{ marginBottom: 16 }}>
        <div className="dgs-row" style={{ gap: 10 }}>
          <ServerGlyph size={22} />
          <div>
            <h2 className="dgs-title" style={{ fontSize: 18 }}>游戏服务器工作台</h2>
            <div className="dgs-muted">Minecraft 五大类多核心管理 · 环境检测 · 原生审批与实时日志</div>
          </div>
        </div>
      </div>
      <GameServerPanel />
    </div>
  );
}

function GameServerSettingsSection() {
  ensurePanelCss();
  const [settings, setSettings] = useState<PluginSettings | null>(null);
  const [settingsFile, setSettingsFile] = useState("");
  const [pluginVersion, setPluginVersion] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const { status, checking, updating, updateMsg, check, triggerUpdate } = usePluginUpdateStatus();

  const loadSettings = useCallback(async () => {
    try {
      const res = await fetch("/api/dsh-game-server/settings");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as {
        settings: PluginSettings;
        settingsFile?: string;
        pluginVersion?: string;
      };
      setSettings(data.settings);
      setSettingsFile(data.settingsFile ?? "");
      setPluginVersion(data.pluginVersion ?? "");
    } catch (error) {
      setNotice({ kind: "err", text: `读取设置失败：${error instanceof Error ? error.message : String(error)}` });
    }
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const onSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    setNotice(null);
    try {
      const res = await fetch("/api/dsh-game-server/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      const data = (await res.json()) as { ok?: boolean; settings?: PluginSettings; error?: string };
      if (!res.ok || !data.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
      if (data.settings) setSettings(data.settings);
      setNotice({ kind: "ok", text: "设置已保存并立即生效。" });
    } catch (error) {
      setNotice({ kind: "err", text: `保存失败：${error instanceof Error ? error.message : String(error)}` });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="dgs-settings">
      <div className="dgs-head" style={{ marginBottom: 0 }}>
        <div>
          <h3 className="dgs-title" style={{ fontSize: 16 }}>游戏服务器设置</h3>
          <div className="dgs-muted">
            当前插件版本：{pluginVersion ? `v${pluginVersion}` : "读取中..."}
            {settingsFile ? ` · 配置文件：${settingsFile}` : ""}
          </div>
        </div>
        <button type="button" className="dgs-btn" disabled={checking} onClick={() => void check(true)}>
          {checking ? "检查中..." : "检查更新"}
        </button>
      </div>

      {notice ? <div className={`dgs-banner ${notice.kind}`}>{notice.text}</div> : null}

      {!settings ? (
        <div className="dgs-card">
          <div className="dgs-muted">正在加载游戏服务器配置...</div>
        </div>
      ) : (
        <form className="dgs-card" onSubmit={onSave} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div className="dgs-field">
            <label className="dgs-label">实例存储目录（instancesDir）</label>
            <input
              className="dgs-input"
              value={settings.instancesDir}
              onChange={(e) => setSettings({ ...settings, instancesDir: e.target.value })}
              placeholder="例如 C:\Users\...\game-servers"
            />
          </div>

          <div className="dgs-grid">
            <div className="dgs-field">
              <label className="dgs-label">默认服务端核心</label>
              <select
                className="dgs-input"
                value={settings.defaultCore}
                onChange={(e) => setSettings({ ...settings, defaultCore: e.target.value })}
              >
                <option value="paper">Paper（插件端 · 已实现）</option>
                <option value="vanilla">Vanilla（原版端）</option>
                <option value="purpur">Purpur（插件端）</option>
                <option value="fabric">Fabric（模组端）</option>
                <option value="neoforge">NeoForge（模组端）</option>
                <option value="velocity">Velocity（群组端）</option>
              </select>
            </div>
            <div className="dgs-field">
              <label className="dgs-label">默认 Minecraft 版本</label>
              <input
                className="dgs-input"
                value={settings.defaultMinecraftVersion}
                onChange={(e) => setSettings({ ...settings, defaultMinecraftVersion: e.target.value })}
                placeholder="1.21.4"
              />
            </div>
            <div className="dgs-field">
              <label className="dgs-label">默认游戏端口</label>
              <input
                className="dgs-input"
                type="number"
                value={settings.defaultPort}
                onChange={(e) => setSettings({ ...settings, defaultPort: Number(e.target.value) || 25565 })}
              />
            </div>
            <div className="dgs-field">
              <label className="dgs-label">默认内存区间（MB）</label>
              <div className="dgs-row" style={{ flexWrap: "nowrap" }}>
                <input
                  className="dgs-input"
                  type="number"
                  value={settings.defaultMinRamMb}
                  onChange={(e) => setSettings({ ...settings, defaultMinRamMb: Number(e.target.value) || 1024 })}
                  title="最小内存 MB"
                />
                <span className="dgs-muted">~</span>
                <input
                  className="dgs-input"
                  type="number"
                  value={settings.defaultMaxRamMb}
                  onChange={(e) => setSettings({ ...settings, defaultMaxRamMb: Number(e.target.value) || 4096 })}
                  title="最大内存 MB"
                />
              </div>
            </div>
          </div>

          <label className="dgs-row" style={{ cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={settings.requireApproval}
              onChange={(e) => setSettings({ ...settings, requireApproval: e.target.checked })}
            />
            <span>AI 执行建服 / 启停等变更操作时，强制弹出 DSH 原生审批确认（推荐开启）</span>
          </label>

          <label className="dgs-row" style={{ cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={settings.autoCheckUpdate}
              onChange={(e) => setSettings({ ...settings, autoCheckUpdate: e.target.checked })}
            />
            <span>打开插件页时自动检查 GitHub 新版本</span>
          </label>

          <div className="dgs-row">
            <button type="submit" className="dgs-btn primary" disabled={saving}>
              {saving ? "保存中..." : "保存设置"}
            </button>
            <button type="button" className="dgs-btn" onClick={() => void loadSettings()}>
              重新加载
            </button>
          </div>
        </form>
      )}

      {status ? (
        <div className="dgs-card">
          <div className="dgs-head" style={{ marginBottom: 0 }}>
            <div>
              <strong>
                {status.source === "error"
                  ? `更新检查失败：${status.error ?? "网络错误"}`
                  : status.updateAvailable && status.latestVersion
                    ? `发现新版本 v${status.latestVersion}`
                    : `已是最新版本（v${status.currentVersion}）`}
              </strong>
              {status.latestCommit ? (
                <div className="dgs-muted">
                  最新推送：{status.latestCommit}
                  {status.latestCommitMessage ? ` (${status.latestCommitMessage})` : ""}
                </div>
              ) : null}
            </div>
            {status.updateAvailable && status.canSelfUpdate && status.latestVersion ? (
              <button type="button" className="dgs-btn primary" disabled={updating} onClick={() => void triggerUpdate()}>
                {updating ? "更新中..." : `一键更新到 v${status.latestVersion}`}
              </button>
            ) : null}
          </div>
          {updateMsg ? <div className="dgs-muted" style={{ marginTop: 6 }}>{updateMsg}</div> : null}
        </div>
      ) : null}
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
      meta: {
        name: string;
        key?: string;
        id?: string;
        order?: number;
        label?: string | (() => string);
        icon?: typeof ServerGlyph;
      },
      component: (...args: any[]) => any,
    ) => () => void;
  };
  layout?: {
    selectPanel?: (id: string) => void;
  };
  inject?: (deps: string[], callback: (scopedCtx: ClientContext) => void) => void;
  effect: (cb: () => void | (() => void), label?: string) => void;
}

export const name = "dsh-ai-game-server-client";
export const inject = ["sidebarRightTabs", "slots"];

export function apply(ctx: ClientContext): void {
  const PLUGIN_ID = "dsh-ai-game-server";

  // 可选捕获 layout.selectPanel，供左二菜单目录点击时切换到主工作台
  if (ctx.inject) {
    ctx.inject(["layout"], (scopedCtx) => {
      if (typeof scopedCtx.layout?.selectPanel === "function") {
        sharedLayoutSelectPanel = (id: string) => scopedCtx.layout?.selectPanel?.(id);
        scopedCtx.effect(() => () => {
          sharedLayoutSelectPanel = undefined;
        });
      }
    });
  }

  // 0. 左侧「工作区」标题栏按钮：展开/收起左二会话菜单目录
  ctx.effect(
    () =>
      ctx.slots.inject("sidebar.workspaces.header.action", () =>
        ctx.slots.register(
          {
            name: "sidebar.workspaces.header.action",
            id: `${PLUGIN_ID}-secondary-menu`,
            order: 10,
          },
          WorkspaceSecondaryMenuAction,
        ),
      ),
    "dsh-ai-game-server:workspace-secondary-menu",
  );

  // 1. 左侧主导航栏入口 + 全屏工作台页面（与 MC 模组工坊 / 饥荒开服 同级）
  ctx.effect(
    () =>
      ctx.slots.inject("sidebar.panellist", () =>
        ctx.slots.register(
          {
            name: "sidebar.panellist",
            id: PLUGIN_ID,
            order: 45,
            label: "游戏服务器",
          },
          ServerGlyph,
        ),
      ),
    "dsh-ai-game-server:sidebar-nav",
  );

  ctx.effect(
    () =>
      ctx.slots.inject("main", () =>
        ctx.slots.register(
          {
            name: "main",
            key: PLUGIN_ID,
          },
          GameServerWorkbenchPage,
        ),
      ),
    "dsh-ai-game-server:main-workbench",
  );

  // 2. 设置中心配置页（DSH「设置」弹窗中的「游戏服务器」标签）
  ctx.effect(
    () =>
      ctx.slots.inject("settings.section", () =>
        ctx.slots.register(
          {
            name: "settings.section",
            id: PLUGIN_ID,
            order: 80,
            label: () => "游戏服务器",
            icon: ServerGlyph,
          },
          GameServerSettingsSection,
        ),
      ),
    "dsh-ai-game-server:settings-section",
  );

  // 3. 会话右侧边栏快捷标签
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
