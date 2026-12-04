import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import type { PluginSettings } from "../contract/types.js";
import { usePluginUpdateStatus } from "../updates/use-plugin-update.js";
import styles from "./GameServerSettings.module.css";

export function GameServerSettings() {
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
    <div className={styles.settings}>
      <div className={styles.head}>
        <div>
          <h3 className={styles.title}>游戏服务器设置</h3>
          <div className={styles.muted}>
            当前插件版本：{pluginVersion ? `v${pluginVersion}` : "读取中..."}
            {settingsFile ? ` · 配置文件：${settingsFile}` : ""}
          </div>
        </div>
        <button type="button" className={styles.btn} disabled={checking} onClick={() => void check(true)}>
          {checking ? "检查中..." : "检查更新"}
        </button>
      </div>

      {notice ? (
        <div className={`${styles.banner} ${notice.kind === "ok" ? styles.bannerOk : styles.bannerErr}`}>
          {notice.text}
        </div>
      ) : null}

      {!settings ? (
        <div className={styles.card}>
          <div className={styles.muted}>正在加载游戏服务器配置...</div>
        </div>
      ) : (
        <form className={`${styles.card} ${styles.form}`} onSubmit={onSave}>
          <div className={styles.field}>
            <label className={styles.label}>实例存储目录（instancesDir）</label>
            <input
              className={styles.input}
              value={settings.instancesDir}
              onChange={(e) => setSettings({ ...settings, instancesDir: e.target.value })}
              placeholder="例如 C:\Users\...\game-servers"
            />
          </div>

          <div className={styles.grid}>
            <div className={styles.field}>
              <label className={styles.label}>默认服务端核心</label>
              <select
                className={styles.input}
                value={settings.defaultCore}
                onChange={(e) => setSettings({ ...settings, defaultCore: e.target.value })}
              >
                <option value="paper">Paper（插件端 · 已实现）</option>
                <option value="vanilla">Vanilla（原版端 · 已接入，待实测）</option>
                <option value="purpur">Purpur（插件端）</option>
                <option value="fabric">Fabric（模组端）</option>
                <option value="neoforge">NeoForge（模组端）</option>
                <option value="velocity">Velocity（群组端）</option>
              </select>
            </div>
            <div className={styles.field}>
              <label className={styles.label}>默认 Minecraft 版本</label>
              <input
                className={styles.input}
                value={settings.defaultMinecraftVersion}
                onChange={(e) => setSettings({ ...settings, defaultMinecraftVersion: e.target.value })}
                placeholder="1.21.4"
              />
            </div>
            <div className={styles.field}>
              <label className={styles.label}>默认游戏端口</label>
              <input
                className={styles.input}
                type="number"
                value={settings.defaultPort}
                onChange={(e) => setSettings({ ...settings, defaultPort: Number(e.target.value) || 25565 })}
              />
            </div>
            <div className={styles.field}>
              <label className={styles.label}>默认内存区间（MB）</label>
              <div className={styles.ramRow}>
                <input
                  className={styles.input}
                  type="number"
                  value={settings.defaultMinRamMb}
                  onChange={(e) => setSettings({ ...settings, defaultMinRamMb: Number(e.target.value) || 1024 })}
                  title="最小内存 MB"
                />
                <span className={styles.muted}>~</span>
                <input
                  className={styles.input}
                  type="number"
                  value={settings.defaultMaxRamMb}
                  onChange={(e) => setSettings({ ...settings, defaultMaxRamMb: Number(e.target.value) || 4096 })}
                  title="最大内存 MB"
                />
              </div>
            </div>
          </div>

          <label className={styles.checkboxRow}>
            <input
              type="checkbox"
              checked={settings.requireApproval}
              onChange={(e) => setSettings({ ...settings, requireApproval: e.target.checked })}
            />
            <span>AI 执行建服 / 启停等变更操作时，强制弹出 DSH 原生审批确认（推荐开启）</span>
          </label>

          <label className={styles.checkboxRow}>
            <input
              type="checkbox"
              checked={settings.autoCheckUpdate}
              onChange={(e) => setSettings({ ...settings, autoCheckUpdate: e.target.checked })}
            />
            <span>打开插件页时自动检查 GitHub 新版本</span>
          </label>

          <div className={styles.row}>
            <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`} disabled={saving}>
              {saving ? "保存中..." : "保存设置"}
            </button>
            <button type="button" className={styles.btn} onClick={() => void loadSettings()}>
              重新加载
            </button>
          </div>
        </form>
      )}

      {status ? (
        <div className={styles.card}>
          <div className={styles.head}>
            <div>
              <strong>
                {status.source === "error"
                  ? `更新检查失败：${status.error ?? "网络错误"}`
                  : status.updateAvailable && status.latestVersion
                    ? `发现新版本 v${status.latestVersion}`
                    : `已是最新版本（v${status.currentVersion}）`}
              </strong>
              {status.latestCommit ? (
                <div className={styles.muted}>
                  最新推送：{status.latestCommit}
                  {status.latestCommitMessage ? ` (${status.latestCommitMessage})` : ""}
                </div>
              ) : null}
            </div>
            {status.updateAvailable && status.canSelfUpdate && status.latestVersion ? (
              <button
                type="button"
                className={`${styles.btn} ${styles.btnPrimary}`}
                disabled={updating}
                onClick={() => void triggerUpdate()}
              >
                {updating ? "更新中..." : `一键更新到 v${status.latestVersion}`}
              </button>
            ) : null}
          </div>
          {updateMsg ? <div className={`${styles.muted} ${styles.updateMsg}`}>{updateMsg}</div> : null}
        </div>
      ) : null}
    </div>
  );
}
