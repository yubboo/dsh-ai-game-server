import { useEffect, useState } from "react";
import { ServerGlyph, SubnavMenuGlyph } from "../icons/Icons.js";
import { SECONDARY_MENU_DIRECTORY, selectMainPanel, type DirectoryMenuItem } from "./menu-directory.js";
import styles from "./WorkspaceSecondaryMenu.module.css";

export function WorkspaceSecondaryMenu() {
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
    selectMainPanel("dsh-ai-game-server");
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("dgs:navigate", { detail: { section: item.section ?? item.id } }));
    }
    setOpen(false);
  };

  return (
    <>
      <button
        type="button"
        className={`${styles.trigger}${open ? ` ${styles.triggerActive}` : ""}`}
        title="左二会话菜单目录（游戏服务器）"
        aria-label="左二会话菜单目录"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <SubnavMenuGlyph />
      </button>
      {open ? (
        <aside className={styles.drawer} aria-label="左二菜单目录">
          <div className={styles.head}>
            <div className={styles.headTitle}>
              <ServerGlyph size={16} />
              <strong>功能菜单目录</strong>
            </div>
            <button type="button" className={styles.trigger} title="收起目录 (Esc)" onClick={() => setOpen(false)}>
              ✕
            </button>
          </div>
          <div className={styles.body}>
            {SECONDARY_MENU_DIRECTORY.map((group) => (
              <div key={group.title}>
                <div className={styles.groupTitle}>{group.title}</div>
                <div className={styles.groupList}>
                  {group.items.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className={`${styles.item}${activeId === item.id ? ` ${styles.itemActive}` : ""}`}
                      onClick={() => onSelectItem(item)}
                    >
                      <span>{item.label}</span>
                      {item.badge ? <span className={styles.tag}>{item.badge}</span> : null}
                    </button>
                  ))}
                </div>
              </div>
            ))}
            {hint ? <div className={styles.hint}>{hint}</div> : null}
          </div>
        </aside>
      ) : null}
    </>
  );
}
