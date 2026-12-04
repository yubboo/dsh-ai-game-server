import { useState } from "react";
import styles from "./UpdateStatus.module.css";
import { isOwnBundleSubject, resolveEffectiveStatus, usePluginUpdateStatus } from "./use-plugin-update.js";

export function PluginDetailVersionSection({ subject }: { subject?: unknown }) {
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
    <div className={styles.section}>
      <div className={styles.head}>
        <span className={styles.title}>版本（GitHub 自动检查）</span>
        <button type="button" className={styles.btn} disabled={checking} onClick={() => void check(true)}>
          {checking ? "检查中..." : "重新检查"}
        </button>
      </div>
      <div className={styles.card}>
        {!status ? (
          <div className={styles.muted}>正在检查 GitHub 最新版本...</div>
        ) : status.source === "error" ? (
          <div className={styles.muted}>
            检查失败：{status.error ?? "无法连接 GitHub"}（当前版本 v{status.currentVersion}）
          </div>
        ) : status.updateAvailable && status.latestVersion ? (
          <div className={styles.stack}>
            <div className={styles.headCompact}>
              <div>
                <strong>可更新到 v{status.latestVersion}</strong>
                <div className={styles.muted}>
                  当前已安装 v{status.currentVersion} · 检查于 {hhmm} · 来源 GitHub
                  {status.latestCommit
                    ? ` · 最新推送 ${status.latestCommit}${status.latestCommitMessage ? ` (${status.latestCommitMessage})` : ""}`
                    : ""}
                </div>
              </div>
              <div className={styles.row}>
                {status.canSelfUpdate ? (
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.btnPrimary}`}
                    disabled={updating}
                    onClick={() => void triggerUpdate()}
                  >
                    {updating ? "更新中..." : `一键更新到 v${status.latestVersion}`}
                  </button>
                ) : null}
                <button type="button" className={styles.btn} onClick={() => void copyInstallUrl()}>
                  {copied ? "已复制地址" : "复制安装地址"}
                </button>
                <a className={styles.btn} href={status.releaseUrl} target="_blank" rel="noreferrer">
                  查看更新
                </a>
              </div>
            </div>
            {updateMsg ? (
              <div className={`${styles.muted} ${updateMsg.startsWith("✔") ? styles.okText : styles.warnText}`}>
                {updateMsg}
              </div>
            ) : null}
            <div className={styles.muted}>
              {status.canSelfUpdate
                ? "点击「一键更新」将通过 DSH pluginManager 自动拉取 GitHub 最新版本；如遇异常也可卸载后粘贴仓库地址重装。"
                : `更新方式：点击右上角「卸载」后，在「添加插件」中粘贴 ${status.installSpec} 即可升级到最新版本。`}
            </div>
          </div>
        ) : (
          <div className={styles.headCompact}>
            <div>
              <strong className={styles.okText}>✔ 已是最新版本（v{status.currentVersion}）</strong>
              <div className={styles.muted}>
                上次检查于 {hhmm} · 来源 GitHub ({status.source === "github-release" ? "Release" : "main 分支"}
                {status.latestVersion ? ` v${status.latestVersion}` : ""})
                {status.latestCommit
                  ? ` · 最新推送 ${status.latestCommit}${status.latestCommitMessage ? ` (${status.latestCommitMessage})` : ""}`
                  : ""}
              </div>
            </div>
            <a className={styles.btn} href={status.repoUrl} target="_blank" rel="noreferrer">
              查看仓库
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
