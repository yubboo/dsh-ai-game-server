# 更新日志（CHANGELOG）

本项目遵循「成组发版、清晰记录」规范：日常开发与修复先归集到 `[Unreleased]`，累积一组完整改动后再统一归档为新版本并发布。

## [Unreleased]

### 新增
- **接入 Mojang Vanilla 原版服务端**：通过官方版本清单获取正式版元数据，校验元数据 SHA-1、服务端 JAR SHA-1 与文件大小，并按元数据检查最低 Java 版本；UI 仅标记为「已接入，待实测」。

### 修复
- （暂无）

### 优化
- **对齐官方 DSH 目录与命名规范重构 `dsh-adapter`**：
  - 将原先单文件 `src/host.ts` 拆分为 `src/host/{types,settings-store,agent-preset,tools,web-routes}.ts` 模块。
  - 将原先单文件 `src/client.tsx` 拆分为 `src/client/{contract,icons,updates,sidebar,workbench,settings}/` 领域目录，统一采用 `PascalCase.tsx` + 同名 `PascalCase.module.css`（配合 `src/css-modules.d.ts` 与 `scripts/build-dsh-plugin.ts` 的 CSS Modules 内联插件）。
  - 在 `AGENTS.md` 中补充百进位版本号规则及官方 DSH 代码组织、目录分层与 `-` / `_` / `.` 命名规范。

---

## [0.1.0] - 2026-12-04

### 新增
- **DSH 左侧主导航工作台**：通过 `sidebar.panellist` 与 `main` 槽位注册「游戏服务器」独立入口与全屏工作台页面，支持环境检测、创建服务端（显式 EULA 确认）、实例启停与实时日志查看。
- **DSH 设置中心配置页**：通过 `settings.section` 槽位在 DSH「设置」弹窗中新增「游戏服务器」配置页，支持配置并持久化 `instancesDir`、默认核心/版本/端口/内存区间、AI 变更审批开关及自动检查更新开关。
- **设置持久化 API**：宿主侧新增 `GET / POST /api/dsh-game-server/settings`，配置保存到 `~/.dsh/game-server-settings.json` 并支持切换实例目录热生效。
- **专属 Agent 预设模式（「游戏服务器运维」）**：插件启用后自动通过 `agentPresets.register` 注册 `id: "game-server"` 专属预设，内置游戏服务端运维人设提示词、EULA 安全约束与 11 个受控工具优先级排序，并出现在 DSH 会话模式切换与「设置 → Agent 预设」中。
- **左二会话菜单目录入口**：在左侧「工作区」标题栏操作区（`sidebar.workspaces.header.action` 槽位）新增菜单目录按钮，点击可展开/收起第二列「功能菜单目录」抽屉，预置「服务端管理 / 运维与排障 / 生态与扩展」三级目录骨架并支持直达主工作台。

### 修复
- **一键更新支持 HMR 热重载免重启**：`POST /api/dsh-game-server/self-update` 改为按精确 commit SHA（`github:yubboo/dsh-ai-game-server#<sha>`）触发 `pluginManager.updateBundle`，检查失败返回值并在 HMR 生效后自动刷新前端界面，无需重启 DSH。

### 优化
- **研发与发布规范**：在 `AGENTS.md` 中新增成组发版、`CHANGELOG.md` 维护与 Conventional Commits 提交规范，并同步优化启动器推送提示。

---

## [0.0.6] - 2026-12-04

### 新增
- **DSH 原生插件运行链路**：完成 `dsh-ai-game-server` 原生插件宿主与前端打包（`lib/index.js` + `lib/client.js`），支持 11 个原生工具、EULA 强校验与 `tools/pre-execute` 审批门禁。
- **GitHub 自动更新检查与一键更新接入**：支持并行查询 GitHub Release 与 `main` 分支精确 commit SHA（避免 `raw.githubusercontent.com` CDN 脏缓存），并接入 `pluginManager.updateBundle` 与 `plugins.detail.actions`。

### 修复
- 修复 esbuild 打包 ESM 宿主产物时 CommonJS 依赖触发 `Dynamic require of "util" is not supported` 的问题。
- 修复 `host.ts` 中 Cordis `inject` 声明与 `pluginManager` 严格作用域访问导致的插件启动异常。
- 修复热重装不重启 DSH 时 `PLUGIN_VERSION` 停留在旧 ESM 缓存导致版本误报的问题。
- 修复 `scripts/launcher.ps1` 核对 `origin` 仓库地址未忽略 `.git` 后缀导致误判的问题。

### 优化
- 优化 `scripts/launcher.ps1` 主菜单冷启动：改为进程内文件与系统监听表检测，冷启动降至约 350ms。
