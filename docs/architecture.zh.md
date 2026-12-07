# 架构与信任边界

[English](architecture.md) | 中文

## 核心定位

`dsh-ai-game-server` 是一个**独立、模块化、纯本地持久化**的游戏服务器自动化运维底座，通过标准 MCP（Streamable HTTP）与外部官方 DSH（DeepSeek Harness，本机或 1Panel / 宝塔部署）解耦协作：

- **业务内核与 AI 基座解耦**：项目本身不重写也不强绑 DSH 运行时升级；控制中心只提供标准 REST/SSE 与受认证的 `/mcp` 端点，官方 DSH 或其他 MCP 客户端升级不影响业务模块。
- **游戏进程与面板/AI 隔离**：所有游戏服务端由宿主机上的独立 Daemon 托管，面板或 DSH 重启/升级不影响在线玩家。
- **多端多核心可扩展**：游戏模块以 Cordis 插件形式挂载到 Daemon，启动时上报工具元数据（含 JSON Schema、风险分级、审批策略、超时与取消能力），控制中心与 MCP 自动发现并暴露。

## 分层

1. **契约层（`packages/contracts/core`）**：通用工具元数据（`ToolDescriptor`）、风险分级（`read` / `low` / `medium` / `high`）、Control Center ↔ Daemon 强类型 WebSocket 协议、任务状态机、审计模型与 Minecraft 五大类核心抽象（不写死任何单一核心）。
2. **Daemon 执行层（`packages/execution/daemon`）**：真正的 Cordis 插件宿主，提供 `ToolRegistryService`（插件注册、按资源键防并发锁、超时与 `AbortSignal` 取消）与 `ControlLinkService`（WS 主动连接、断线重连、能力上报、日志/事件上报）。
3. **游戏模块层（`packages/games/*`）**：
   - `packages/games/minecraft`：公共 Minecraft 运行时（Java 检测、EULA 强校验、本地沙箱目录守卫、流式 SHA-256 校验、JVM 启停、`stdin` 优雅 `stop`、日志与崩溃报告读取、健康探测）+ 可插拔核心注册表，支持按五大类（`vanilla` 原版端、`plugin` 插件端、`modded` 模组端、`hybrid` 混合端、`proxy` 群组端）扩展。
   - 后续其他游戏（如 SteamCMD、幻兽帕鲁等）以独立 `packages/games/<game>` 插件包横向扩展，零修改控制中心与 MCP。
4. **控制中心内核（`packages/control/api`）**：纯本地 `node:sqlite` 存储（`data/control.db`），拆分为 `SqliteStore`、`NodeRegistry`、`TaskOrchestrator`、`DaemonHub`、`McpBridge`、`HttpServer`。不直接依赖 DSH 包。
   - **只读工具（`riskLevel === "read"`）**：自动放行并支持同步等待 Daemon 执行结果，让 AI（大肥鱼）与网页直接拿到实时结果。
   - **变更工具**：先落库待审批（`pending-approval`），批准后下发 Daemon 执行，全过程记录开发/运维审计日志。
5. **外部 DSH 接入包（`packages/ai/dsh-adapter`）**：为本机、1Panel 或宝塔部署的官方 DSH 提供原生插件与安全 `cordis.patch.yml`（连接受令牌保护的 `/mcp`，并支持禁用默认通用 shell/任意文件工具）。
6. **控制中心界面（`packages/ui/control-center`）**：四栏指挥中心 + Bento 矩阵 React 控制台，通过 REST + SSE 实时查看节点、任务审批、审计与开发日志、管理实例，并提供一键复制给官方 DSH 的 MCP/Patch 接入配置。

## 安全与审批

- 默认仅监听回环地址 `127.0.0.1` 并要求 Bearer 令牌；非回环监听必须配置 TLS。
- AI 不获得通用 shell、任意宿主机文件或 Docker Socket；所有文件读写/日志读取/配置修改严格限制在受控实例沙箱目录内。
- 创建 Minecraft 实例必须显式传入 `eulaAccepted=true`，不能由模型推断或默认勾选。
- Paper 核心仅使用 PaperMC Fill v3，下载时流式校验上游 SHA-256；Vanilla 校验官方清单与 JAR SHA-1/大小。
- 数据全部纯本地存储（`data/control.db` + `data/instances/`），首阶段不涉及云端存储。

## 上游核验记录

- **PaperMC Fill v3（2026-12-04）**：使用 `https://fill.papermc.io/v3/projects/paper`，带有效 `User-Agent`，仅选 `STABLE` 构建并校验 SHA-256；按版本动态核对 Java 最低版本。
- **DSH（2026-12-04）**：官方仓库 `deepseek-ai/deepseek-harness`（MIT，Developer Preview）。本项目通过标准 MCP Streamable HTTP 与 `cordis.patch.yml` 接入官方 DSH，不侵入 DSH 内部 Cordis 树，支持本机及 1Panel/宝塔部署的官方 DSH 独立升级。
