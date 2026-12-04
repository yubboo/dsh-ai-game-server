import styles from "./UpdateStatus.module.css";
import { isOwnBundleSubject, resolveEffectiveStatus, usePluginUpdateStatus } from "./use-plugin-update.js";

export function PluginDetailUpdateAction({ subject }: { subject?: unknown }) {
  const { status: rawStatus, updating, updateMsg, triggerUpdate } = usePluginUpdateStatus();
  const status = resolveEffectiveStatus(rawStatus, subject);
  if (!isOwnBundleSubject(subject) || !status?.updateAvailable || !status.latestVersion || !status.canSelfUpdate) {
    return null;
  }
  return (
    <span className={styles.actionWrap}>
      <button
        type="button"
        className={`${styles.btn} ${styles.btnPrimary}`}
        disabled={updating}
        onClick={() => void triggerUpdate()}
      >
        {updating ? "更新中..." : `更新到 v${status.latestVersion}`}
      </button>
      {updateMsg ? (
        <span className={`${styles.muted} ${updateMsg.startsWith("✔") ? styles.okText : styles.warnText}`}>
          {updateMsg}
        </span>
      ) : null}
    </span>
  );
}
