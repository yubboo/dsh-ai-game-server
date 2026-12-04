import { ServerGlyph } from "../icons/Icons.js";
import { GameServerPanel } from "./GameServerPanel.js";
import styles from "./GameServerWorkbench.module.css";

export function GameServerWorkbench() {
  return (
    <div className={styles.workbench}>
      <div className={styles.header}>
        <ServerGlyph size={22} />
        <div>
          <h2 className={styles.title}>游戏服务器工作台</h2>
          <div className={styles.subtitle}>Minecraft 五大类多核心管理 · 环境检测 · 原生审批与实时日志</div>
        </div>
      </div>
      <GameServerPanel />
    </div>
  );
}
