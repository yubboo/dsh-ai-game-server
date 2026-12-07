# 项目开发规则

- 先核对需求与上游接口，再编码；不确定的外部接口先查官方文档。
- 保持 packages/<scope>/<package> 两层业务包布局，apps 仅装配服务。
- 只做任务相关改动，禁止改动其他项目。
- 手动控制和 AI 调用共享业务 API、审批和审计。
- 禁止给 AI 通用 shell、任意宿主机文件和 Docker Socket。
- 任何 Paper 安装都要验证 SHA-256；创建服务端前要求用户明确同意 EULA。
- 只有实测过的平台才能在文档中写成“支持”。
- 运行 pnpm test、pnpm typecheck、pnpm build，并如实记录结果。
- **前端与 UI 改动必须通过内置浏览器实机验收**：每次完成任何界面、布局或样式改动后，必须启动本地服务并通过内置浏览器打开实际页面验收视觉效果、交互与响应式布局，确保真实可见、无错位后再交付。
- **高端 UI 动效与平滑过渡规范**：遵循项目 `.agent/skills/impeccable`（含 `animate`、`craft-floor`）与 `taste-skill` 规范；所有视图切换、弹窗/悬浮卡片展开、侧栏折叠、按钮悬停/按压与主操作微扫光均须采用 GPU 加速的平滑指数缓动（`transform` / `opacity` / `box-shadow`，拒绝生硬瞬切与卡顿），并完整支持 `prefers-reduced-motion: reduce`。
- **对齐官方 DSH 的中英双语文档规范**：项目对外 Markdown 文档（如 `README.md`、`SAFETY.md`、`packages/*/README.md`、`docs/*.md` 等）统一提供英文版（`*.md`）与中文版（`*.zh.md`）两套文件；英文版顶部放置 `English | [中文](NAME.zh.md)`，中文版顶部放置 `[English](NAME.md) | 中文`，后续更新文档须同步维护双语版本。

## 版本发布、更新日志与提交规范

- **成组发版，禁止碎步刷版本号**：开发新功能或修复问题时，不要每改完单个小点就递增版本号推送；应先在本地累积一组完整的「新增 / 修复 / 优化」，确认整体可用后再统一升版发布。
- **推送时自动按百进位规则递增版本**：当用户要求「推送」时，必须先通过 `git log` 与 `package.json` 核对上一次推送的实际版本，**自动递增一个版本**（每 100 个小版本进位一次大版本：`0.0.1` → … → `0.0.100` → `0.1.0` → … → `0.1.100` → `0.2.0` → … → `1.0.0`），同步更新根目录 `package.json`、`packages/ai/dsh-adapter/package.json`、归档 `CHANGELOG.md`，执行 `pnpm typecheck && pnpm test && pnpm build` 通过后再提交并推送到远端。
- **持续维护 `CHANGELOG.md`**：每次完成功能新增、缺陷修复或体验优化后，先按 `新增 / 修复 / 优化` 分类写入根目录 `CHANGELOG.md` 的 `## [Unreleased]` 区块；正式发版时再将 `Unreleased` 归档为对应版本号与日期。
- **规范的 Git 提交说明（Conventional Commits）**：每次提交与推送必须清晰写明改动类型、模块范围与具体内容（如 `feat(dsh-adapter): 新增左侧导航工作台与设置中心配置页`、`fix(minecraft): 修复 Paper SHA-256 校验逻辑`、`chore(launcher): 优化启动器冷启动速度`、`release(dsh): v0.1.0`），禁止只写纯版本号或无意义占位说明。

## 代码组织、目录分层与命名规范（对齐官方 DSH）

- **包目录结构**：每个插件/业务包遵循 `src/` + `tests/`（及按需 `locale/`）分离布局；宿主与前端严格隔离：`src/index.ts` 及宿主模块放顶层，浏览器端代码统一收口在 `src/client/` 下。
- **按领域子目录模块化拆分（禁止单文件巨石）**：
  - `src/client/` 下按职责建立语义化子目录（如 `workbench/`、`settings/`、`sidebar/`、`updates/`、`contract/`、`model/`），顶层仅保留 `index.ts`、`apply.ts`、`stores.ts`、`locale.ts` 等装配与公共模块。
  - 宿主侧同样按职责拆分为路由、工具、预设、设置、更新检查等独立模块，避免单文件堆叠上千行代码。
- **文件与组件命名规范**：
  - **React 组件文件**：使用 `PascalCase.tsx`（如 `AssistantMarkdown.tsx`、`GameServerWorkbench.tsx`）。
  - **组件样式文件**：与组件同名并列，使用 `PascalCase.module.css`（如 `AssistantMarkdown.module.css`），配合 `src/css-modules.d.ts` 类型声明，避免手写全局 `<style>` 字符串拼接。
  - **普通逻辑模块与目录名**：统一使用 `kebab-case`（如 `update-checker.ts`、`chat-settings.ts`、`conversation-nodes/`）。
- **三种符号（`-` / `_` / `.`）使用约定**：
  - **连字符 `-`**：用于所有**目录名**、**普通 `.ts` 模块名**、**包名**、**CSS 类名/自定义属性**与 **URL 路径**（如 `update-checker.ts`、`ui-chat`、`--dsw-alias-bg-layer-1`）。
  - **点号 `.`**：用于**文件角色/环境/类型后缀限定**（如 `.module.css`、`.d.ts`、`.test.ts`、`.config.ts`、`tsconfig.client.json`、`tsconfig.host.json`、`README.zh.md`）以及 **DSH Slot 命名空间**（如 `sidebar.panellist`、`settings.section`）。
  - **下划线 `_`**：**禁止用于文件名与目录名**；仅用于代码层的未使用参数（`_args`）、内部/编译期常量（`__DSH_PLUGIN_VERSION__`）及 AI 工具名/协议字段（`minecraft_instance_create`）。
