import styles from "./UpdateStatus.module.css";
import { isOwnBundleSubject, resolveEffectiveStatus, usePluginUpdateStatus } from "./use-plugin-update.js";

export function PluginDetailUpdateBadge({ subject }: { subject?: unknown }) {
  const { status: rawStatus } = usePluginUpdateStatus();
  const status = resolveEffectiveStatus(rawStatus, subject);
  if (!isOwnBundleSubject(subject) || !status?.updateAvailable || !status.latestVersion) {
    return null;
  }
  return <span className={styles.chip}>可更新到 v{status.latestVersion}</span>;
}
