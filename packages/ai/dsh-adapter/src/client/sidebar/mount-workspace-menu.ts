import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { WorkspaceSecondaryMenu } from "./WorkspaceSecondaryMenu.js";
import styles from "./WorkspaceSecondaryMenu.module.css";

const WORKSPACE_HEADER_SELECTOR = "[data-sidebar-workspace-header]";
const WORKSPACE_LIST_SELECTOR = "[data-sidebar-list-area]";

interface MountedMenu {
  container: HTMLDivElement;
  portalTarget: HTMLDivElement;
  root: ReturnType<typeof createRoot>;
}

interface MountedWorkspaceMenu {
  header: HTMLElement;
  listArea: HTMLElement;
  menu: MountedMenu;
}

export function mountWorkspaceHeaderMenu(): () => void {
  if (typeof document === "undefined" || typeof MutationObserver === "undefined" || !document.documentElement) {
    return () => {};
  }

  let mounted: MountedWorkspaceMenu | undefined;
  const removeMenu = () => {
    if (!mounted) return;
    mounted.menu.root.unmount();
    mounted.listArea.removeAttribute("data-dgs-directory-open");
    mounted.menu.container.remove();
    mounted.menu.portalTarget.remove();
    mounted = undefined;
  };

  const reconcile = () => {
    const header = document.querySelector<HTMLElement>(WORKSPACE_HEADER_SELECTOR);
    const listArea = document.querySelector<HTMLElement>(WORKSPACE_LIST_SELECTOR);
    if (
      mounted?.header === header
      && mounted.listArea === listArea
      && mounted.menu.container.parentElement === header
      && mounted.menu.portalTarget.parentElement === listArea
    ) return;
    removeMenu();
    if (!header || !listArea) return;

    const container = document.createElement("div");
    container.className = styles.mountPoint ?? "";
    container.dataset.dgsWorkspaceMenu = "true";

    // Keep the native search element intact. Its input lives two levels below
    // the toolbar; place our control after that wrapper as a separate sibling.
    const searchInput = header.querySelector<HTMLInputElement>('input[type="text"]');
    const searchSlot = searchInput?.parentElement?.parentElement;
    const nextToolbarItem = searchSlot?.parentElement === header ? searchSlot.nextElementSibling : null;
    header.insertBefore(container, nextToolbarItem);

    const portalTarget = document.createElement("div");
    portalTarget.className = styles.portalMount ?? "";
    portalTarget.dataset.dgsDirectoryMount = "true";
    listArea.append(portalTarget);

    const root = createRoot(container);
    mounted = { header, listArea, menu: { container, portalTarget, root } };
    root.render(createElement(WorkspaceSecondaryMenu, { header, listArea, portalTarget }));
  };

  const observer = new MutationObserver(reconcile);
  observer.observe(document.documentElement, { childList: true, subtree: true });
  reconcile();

  return () => {
    observer.disconnect();
    removeMenu();
  };
}
