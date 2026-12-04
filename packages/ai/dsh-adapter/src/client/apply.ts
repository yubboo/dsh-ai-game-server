import type { ClientContext } from "./contract/types.js";
import { ServerGlyph } from "./icons/Icons.js";
import { GameServerSettings } from "./settings/GameServerSettings.js";
import { WorkspaceSecondaryMenu } from "./sidebar/WorkspaceSecondaryMenu.js";
import { setLayoutSelectPanel } from "./sidebar/menu-directory.js";
import { PluginDetailUpdateAction } from "./updates/PluginDetailUpdateAction.js";
import { PluginDetailUpdateBadge } from "./updates/PluginDetailUpdateBadge.js";
import { PluginDetailVersionSection } from "./updates/PluginDetailVersionSection.js";
import { GameServerPanel } from "./workbench/GameServerPanel.js";
import { GameServerWorkbench } from "./workbench/GameServerWorkbench.js";

export function apply(ctx: ClientContext): void {
  const PLUGIN_ID = "dsh-ai-game-server";

  // 可选捕获 layout.selectPanel，供左二菜单目录点击时切换到主工作台
  if (ctx.inject) {
    ctx.inject(["layout"], (scopedCtx) => {
      if (typeof scopedCtx.layout?.selectPanel === "function") {
        setLayoutSelectPanel((id: string) => scopedCtx.layout?.selectPanel?.(id));
        scopedCtx.effect(() => () => {
          setLayoutSelectPanel(undefined);
        });
      }
    });
  }

  // 0. 左侧「工作区」标题栏按钮：展开/收起左二会话菜单目录
  ctx.effect(
    () =>
      ctx.slots.inject("sidebar.workspaces.header.action", () =>
        ctx.slots.register(
          {
            name: "sidebar.workspaces.header.action",
            id: `${PLUGIN_ID}-secondary-menu`,
            order: 10,
          },
          WorkspaceSecondaryMenu,
        ),
      ),
    "dsh-ai-game-server:workspace-secondary-menu",
  );

  // 1. 左侧主导航栏入口 + 全屏工作台页面
  ctx.effect(
    () =>
      ctx.slots.inject("sidebar.panellist", () =>
        ctx.slots.register(
          {
            name: "sidebar.panellist",
            id: PLUGIN_ID,
            order: 45,
            label: "游戏服务器",
          },
          ServerGlyph,
        ),
      ),
    "dsh-ai-game-server:sidebar-nav",
  );

  ctx.effect(
    () =>
      ctx.slots.inject("main", () =>
        ctx.slots.register(
          {
            name: "main",
            key: PLUGIN_ID,
          },
          GameServerWorkbench,
        ),
      ),
    "dsh-ai-game-server:main-workbench",
  );

  // 2. 设置中心配置页（DSH「设置」弹窗中的「游戏服务器」标签）
  ctx.effect(
    () =>
      ctx.slots.inject("settings.section", () =>
        ctx.slots.register(
          {
            name: "settings.section",
            id: PLUGIN_ID,
            order: 80,
            label: () => "游戏服务器",
            icon: ServerGlyph,
          },
          GameServerSettings,
        ),
      ),
    "dsh-ai-game-server:settings-section",
  );

  // 3. 会话右侧边栏快捷标签
  ctx.effect(
    () =>
      ctx.sidebarRightTabs.register({
        id: PLUGIN_ID,
        kind: "game-server",
        priority: "extension",
        title: () => "游戏服务器",
        guide: [
          {
            id: "game-server",
            order: 45,
            title: () => "游戏服务器",
            description: () => "管理 Minecraft 多核心服务端、环境检测与实时日志",
            icon: ServerGlyph,
          },
        ],
      }),
    "dsh-ai-game-server:tab-type",
  );

  ctx.effect(
    () =>
      ctx.slots.inject("sidebar.right.pane.tab", () =>
        ctx.slots.register(
          {
            name: "sidebar.right.pane.tab",
            key: PLUGIN_ID,
          },
          GameServerPanel,
        ),
      ),
    "dsh-ai-game-server:tab-body",
  );

  // 4. DSH 插件详情页：GitHub 自动版本检查卡片、更新徽章与一键更新按钮
  ctx.effect(
    () =>
      ctx.slots.inject("plugins.detail.badge", () =>
        ctx.slots.register(
          {
            name: "plugins.detail.badge",
            id: "dsh-ai-game-server-update-badge",
          },
          PluginDetailUpdateBadge,
        ),
      ),
    "dsh-ai-game-server:detail-badge",
  );

  ctx.effect(
    () =>
      ctx.slots.inject("plugins.detail.actions", () =>
        ctx.slots.register(
          {
            name: "plugins.detail.actions",
            id: "dsh-ai-game-server-update-action",
          },
          PluginDetailUpdateAction,
        ),
      ),
    "dsh-ai-game-server:detail-actions",
  );

  ctx.effect(
    () =>
      ctx.slots.inject("plugins.detail.section", () =>
        ctx.slots.register(
          {
            name: "plugins.detail.section",
            id: "dsh-ai-game-server-version-section",
          },
          PluginDetailVersionSection,
        ),
      ),
    "dsh-ai-game-server:detail-section",
  );
}
