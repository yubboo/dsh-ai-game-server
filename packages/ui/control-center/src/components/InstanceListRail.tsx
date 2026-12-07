import type { MinecraftInstanceSummary } from "@dsh-ai-game-server/contracts-core";
import { PlusIcon, RefreshIcon } from "./Icons.tsx";
import styles from "./InstanceListRail.module.css";

interface InstanceListRailProps {
  instances: MinecraftInstanceSummary[];
  selectedInstanceId: string;
  onSelectInstance: (instanceId: string) => void;
  selectedNodeId: string;
  onRefresh: () => void;
  onOpenCreate: () => void;
  busy: boolean;
}

export function InstanceListRail({
  instances,
  selectedInstanceId,
  onSelectInstance,
  selectedNodeId,
  onRefresh,
  onOpenCreate,
  busy,
}: InstanceListRailProps) {
  return (
    <aside className={styles.sidebar} aria-label="实例列表">
      <div className={styles.topbar}>
        <div className={styles.capsule}>
          <span className={styles.title}>实例</span>
          <div className={styles.headActions}>
            <button
              type="button"
              className={styles.iconBtn}
              title="刷新状态"
              aria-label="刷新状态"
              disabled={!selectedNodeId || busy}
              onClick={onRefresh}
            >
              <RefreshIcon size={14} />
            </button>
            <button
              type="button"
              className={styles.iconBtn}
              title="新建实例"
              aria-label="新建实例"
              disabled={!selectedNodeId || busy}
              onClick={onOpenCreate}
            >
              <PlusIcon size={15} />
            </button>
          </div>
        </div>
      </div>

      <div className={styles.list}>
        {instances.length === 0 ? (
          <div className={styles.empty}>暂无实例</div>
        ) : (
          instances.map((inst) => {
            const running = inst.state === "running";
            return (
              <button
                key={inst.instanceId}
                type="button"
                className={`${styles.item} ${inst.instanceId === selectedInstanceId ? styles.itemActive : ""}`}
                onClick={() => onSelectInstance(inst.instanceId)}
              >
                <span className={styles.itemMain}>
                  <span className={`${styles.dot} ${running ? `${styles.dotOnline} pulse-live` : ""}`} />
                  <span className={`${styles.itemName} mono`}>{inst.instanceId}</span>
                </span>
                <span className={`${styles.itemMeta} mono`}>{inst.core}</span>
              </button>
            );
          })
        )}
      </div>
    </aside>
  );
}
