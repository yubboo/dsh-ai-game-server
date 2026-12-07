import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ServerGlyph, SubnavMenuGlyph } from "../icons/Icons.js";
import { requestWorkbenchNavigation } from "../workbench/workbench-navigation.js";
import { SECONDARY_MENU_DIRECTORY, selectMainPanel, type DirectoryMenuItem } from "./menu-directory.js";
import styles from "./WorkspaceSecondaryMenu.module.css";

interface WorkspaceSecondaryMenuProps {
  header: HTMLElement;
  listArea: HTMLElement;
  portalTarget: HTMLElement;
}

const DIRECTORY_CONTENT_ID = "dgs-workspace-menu-content";

export function WorkspaceSecondaryMenu({ header, listArea, portalTarget }: WorkspaceSecondaryMenuProps) {
  const [open, setOpen] = useState(false);
  const [activeId, setActiveId] = useState("instances");
  const [hint, setHint] = useState("");
  const triggerRef = useRef<HTMLButtonElement>(null);

  const setDirectoryOpen = (next: boolean) => {
    if (next) listArea.setAttribute("data-dgs-directory-open", "true");
    else listArea.removeAttribute("data-dgs-directory-open");
    setOpen(next);
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setDirectoryOpen(false);
        triggerRef.current?.focus();
      }
    };
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node) || triggerRef.current?.contains(target)) return;
      if (header.contains(target) || !listArea.contains(target)) setDirectoryOpen(false);
    };
    const onFocusIn = (event: FocusEvent) => {
      const target = event.target;
      if (target instanceof Node && header.contains(target) && !triggerRef.current?.contains(target)) {
        setDirectoryOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("focusin", onFocusIn);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("focusin", onFocusIn);
    };
  }, [open, header, listArea]);

  const onSelectItem = (item: DirectoryMenuItem) => {
    if (item.action === "planned") {
      setHint(`「${item.label}」已预留目录入口，将在后续版本接入。`);
      return;
    }
    setActiveId(item.id);
    setHint("");
    selectMainPanel("dsh-ai-game-server");
    requestWorkbenchNavigation(item.section ?? "instances");
    setDirectoryOpen(false);
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={`${styles.trigger}${open ? ` ${styles.triggerActive}` : ""}`}
        title="功能菜单目录"
        aria-label="切换功能菜单目录"
        aria-controls={DIRECTORY_CONTENT_ID}
        aria-expanded={open}
        onClick={() => setDirectoryOpen(!open)}
      >
        <SubnavMenuGlyph />
      </button>
      {open ? createPortal(
        <aside className={styles.directoryView} id={DIRECTORY_CONTENT_ID} aria-label="功能菜单目录">
          <div className={styles.directoryHeader}>
            <div className={styles.headTitle}>
              <ServerGlyph size={16} />
              <strong>功能菜单目录</strong>
            </div>
            <button
              type="button"
              className={styles.close}
              title="收起目录 (Esc)"
              aria-label="收起功能菜单目录"
              onClick={() => setDirectoryOpen(false)}
            >
              <svg viewBox="0 0 16 16" width="16" height="16" fill="none" aria-hidden="true">
                <path d="m4 4 8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
            </button>
          </div>
          <div className={styles.directoryBody}>
            {SECONDARY_MENU_DIRECTORY.map((group) => (
              <div key={group.title}>
                <div className={styles.groupTitle}>{group.title}</div>
                <div className={styles.groupList}>
                  {group.items.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className={`${styles.item}${activeId === item.id ? ` ${styles.itemActive}` : ""}`}
                      aria-current={activeId === item.id ? "page" : undefined}
                      onClick={() => onSelectItem(item)}
                    >
                      <span>{item.label}</span>
                      {item.badge ? <span className={styles.tag}>{item.badge}</span> : null}
                    </button>
                  ))}
                </div>
              </div>
            ))}
            {hint ? <div className={styles.hint} role="status">{hint}</div> : null}
          </div>
        </aside>,
        portalTarget,
      ) : null}
    </>
  );
}
