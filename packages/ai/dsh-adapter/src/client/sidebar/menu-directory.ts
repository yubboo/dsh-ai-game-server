import type { WorkbenchSection } from "../workbench/workbench-navigation.js";

export interface DirectoryMenuItem {
  id: string;
  label: string;
  badge?: string;
  action: "workbench" | "planned";
  section?: WorkbenchSection;
}

export interface DirectoryMenuGroup {
  title: string;
  items: DirectoryMenuItem[];
}

export const SECONDARY_MENU_DIRECTORY: DirectoryMenuGroup[] = [
  {
    title: "服务端管理",
    items: [
      { id: "instances", label: "实例总览", action: "workbench", section: "instances" },
      { id: "create", label: "快速建服（Paper / 多核心）", action: "workbench", section: "create" },
      { id: "env-check", label: "Java 与环境检测", action: "workbench", section: "env-check" },
    ],
  },
  {
    title: "运维与排障",
    items: [
      { id: "logs", label: "实时控制台日志", action: "workbench", section: "logs" },
      { id: "configs", label: "配置文件沙箱管理", badge: "规划中", action: "planned" },
      { id: "crash", label: "崩溃报告分析", badge: "规划中", action: "planned" },
    ],
  },
  {
    title: "生态与扩展",
    items: [
      { id: "plugins-mods", label: "插件与模组中心", badge: "规划中", action: "planned" },
      { id: "snapshots", label: "实例快照与回滚", badge: "规划中", action: "planned" },
    ],
  },
];

let layoutSelectPanelFn: ((panelId: string) => void) | undefined;

export function setLayoutSelectPanel(fn: ((panelId: string) => void) | undefined): void {
  layoutSelectPanelFn = fn;
}

export function selectMainPanel(panelId: string): void {
  try {
    layoutSelectPanelFn?.(panelId);
  } catch {
    // Ignore if layout panel switcher is unavailable in current view.
  }
}
