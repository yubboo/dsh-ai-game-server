# 更新日志（CHANGELOG）

本项目遵循「成组发版、清晰记录」规范：日常开发与修复先归集到 `[Unreleased]`，累积一组完整改动后再统一归档为新版本并发布。

## [Unreleased]

---

## [0.0.5] - 2026-12-08

### 新增
- **新增受控服务端指令发送与沙箱配置编辑（`minecraft.command.send` / `minecraft.files.write`）**：支持向运行中实例 `stdin` 发送单行受控指令及在线编辑白名单配置文件（`.properties/.yml/.yaml/.json/.toml/.txt`，禁止修改 `eula.txt` 与 `instance.json`），写入前自动备份至 `.backups/` 并强制走人工审批与审计，同步接入控制中心实例详情工作台与 MCP。
- **实现四域三栏上下文联动导航（`SecondarySidebar`）**：左一图标栏（实例管理 / 实时终端 / 审批与审计 / MCP 接入）动态联动左二二级目录与中间主画布。
- **对齐官方 DSH 建立中英双语文档体系**：新增 `README.md` / `README.zh.md`、`SAFETY.md` / `SAFETY.zh.md` 与 `packages/ai/dsh-adapter/README.md` / `README.zh.md` 双向切换入口，并将中英双语文档规范与内置浏览器实机验收规则写入 `AGENTS.md`。
- **接入 Mojang Vanilla 原版服务端**：通过官方版本清单获取正式版元数据，校验元数据 SHA-1、服务端 JAR SHA-1 与文件大小，并按元数据检查最低 Java 版本；UI 仅标记为「已接入，待实测」。

### 修复
- **修复游戏服务器 Agent 预设加载失败**：在预设子组合中使用官方 `@deepseek-ai/dsh-persona` 定义专属人设，避免重复挂载主配置已注册的 `dsh-system-prompt` 服务。
- **修正工作区菜单入口与展示位置**：在原生搜索框旁增加独立切换按钮，菜单在工作区列表区域内切换显示；保留 DSH 搜索框节点、状态与交互。
- **接通工作区菜单与服务器操作区**：实例总览、快速建服、Java 环境检测和实时日志入口会切换到工作台并定位对应区域；Java 入口会自动执行环境检查，规划中的功能不再显示成已选中。
- **恢复工作区标题栏菜单入口**：移除 DSH 未声明的 `sidebar.workspaces.header.action` 注入，改为在官方稳定标记上挂载菜单，并在插件卸载或标题栏重建时清理。

### 优化
- **重构独立控制中心 UI 为四栏可拖拽工作台与专属设置中心（`packages/ui/control-center`）**：
  - 移植 4 轨道 CSS Grid 壳层、50% 阈值弹性磁吸拖拽手柄、三栏悬浮圆角胶囊顶栏与严格贴栏悬浮卡片几何。
  - 新增深色 / 跟随系统 / 浅色三档主题切换（全 CSS 变量纯黑白高级灰体系）、游戏服务器专属设置中心弹窗（`Ctrl+,` / `Ctrl+B` / `Ctrl+J`）与 `InstanceDetailPanel` 单实例详情工作台（概览诊断、沙箱文件只读查看、关键字过滤日志）。
- **同步升级 DSH 原生插件工作台为多栏 Bento 矩阵风格（`packages/ai/dsh-adapter`）**：
  - 新增 `TelemetryVisuals.tsx`（SVG 趋势折线与环形状态仪），使用 CSS 容器查询（`@container`）在 DSH 宽屏主工作台呈现非对称 Bento Hero + 双栏实例矩阵/建服工作区 + 级别过滤终端，在 DSH 右侧窄栏自动平滑退化为紧凑单列。
- **重做游戏服务器工作台信息层级**：精简重复卡片，增加清晰的状态栏与字段标签，改善实例状态和空态展示，并适配窄屏布局。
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
