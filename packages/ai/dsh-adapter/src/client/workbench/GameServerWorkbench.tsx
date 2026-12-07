import { useEffect, useRef, useState } from "react";
import { ServerGlyph } from "../icons/Icons.js";
import { subscribeWorkbenchNavigation, type WorkbenchNavigationRequest, type WorkbenchSection } from "./workbench-navigation.js";
import { GameServerPanel } from "./GameServerPanel.js";
import styles from "./GameServerWorkbench.module.css";

const SECTION_TARGETS: Record<WorkbenchSection, string> = {
  instances: "managed-instances",
  create: "create-instance",
  "env-check": "create-instance",
  logs: "server-logs",
};

export function GameServerWorkbench() {
  const workbenchRef = useRef<HTMLDivElement>(null);
  const [navigationRequest, setNavigationRequest] = useState<WorkbenchNavigationRequest>();

  useEffect(() => subscribeWorkbenchNavigation(setNavigationRequest), []);

  useEffect(() => {
    if (!navigationRequest) return;
    const targetId = SECTION_TARGETS[navigationRequest.section];
    workbenchRef.current?.querySelector<HTMLElement>(`#${targetId}`)?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }, [navigationRequest]);

  return (
    <div ref={workbenchRef} className={styles.workbench}>
      <header className={styles.header}>
        <div className={styles.brandRow}>
          <div className={styles.brandIcon}>
            <ServerGlyph size={20} />
          </div>
          <div>
            <h2 className={styles.title}>游戏服务器指挥台</h2>
            <div className={styles.subtitle}>Minecraft 五大类多核心矩阵 · SHA-256 校验 · 原生审批与实时日志</div>
          </div>
        </div>
        <div className={styles.securityPill}>
          <span className={styles.securityDot} aria-hidden="true" />
          安全沙箱已锁定 · 显式 EULA 保护
        </div>
      </header>
      <GameServerPanel
        {...(navigationRequest?.section === "env-check"
          ? { environmentCheckRequestId: navigationRequest.requestId }
          : {})}
      />
    </div>
  );
}
