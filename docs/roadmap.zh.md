# 阶段计划与验收

[English](roadmap.md) | 中文

## Phase 0 & 1：解耦底座与核心闭环（当前阶段）

- [ ] **契约与协议重构（`packages/contracts/core`）**：通用工具元数据、风险分级（`read`/`low`/`medium`/`high`）、强类型 WS 协议帧、任务状态机（含重启恢复与取消）、Minecraft 五大类核心模型（`vanilla` / `plugin` / `modded` / `hybrid` / `proxy`）。
- [ ] **真正的 Cordis Daemon 宿主（`packages/execution/daemon`）**：`ToolRegistryService`（插件注册、按资源键防并发锁、超时与 `AbortSignal`）、`ControlLinkService`（主动注册、能力上报、断线重连、日志流）。
- [ ] **通用 Minecraft 插件与 Paper 样板（`packages/games/minecraft`）**：公共运行时 + 五大类核心注册表 + `paper` 核心实装（Fill v3、流式 SHA-256、`stdin` 优雅 `stop`、`dispose` 清理、日志读取与沙箱配置读取）。
- [ ] **控制中心内核（`packages/control/api`）**：纯本地 `node:sqlite` 持久化、模块化拆分、僵尸任务重启恢复、只读工具同步等待结果、变更工具审批流、动态 MCP Server、SSE 实时日志/事件流，解除对 `dsh-adapter` 的强依赖。
- [ ] **外部官方 DSH 接入包与控制中心 UI（`packages/ai/dsh-adapter` + `packages/ui/control-center`）**：生成给本机/1Panel/宝塔 DSH 使用的安全 `cordis.patch.yml`，完成 DSH 原生工作台与四栏 Bento 矩阵控制台。

## Phase 2：Minecraft 多大类核心补全

- [ ] 原版端（Vanilla）官方 manifest 接入代码已完成；待用户确认 EULA 后进行真实服务端环境实测，再更新为已支持。
- [ ] 插件端扩展（Purpur / Folia）。
- [ ] 模组端（Fabric / NeoForge / Forge）。
- [ ] 群组端（Velocity）。

## Phase 3：大肥鱼（DSH）自主排障与生态闭环

- [ ] 插件/模组检索、版本兼容校验与受控安装（Modrinth / Hangar），支持启用/禁用与冲突排查。
- [ ] 实例沙箱配置文件受控编辑（写入前自动备份）。
- [ ] 崩溃报告（`crash-reports/`）结构化提取与日志检索增强。
- [ ] 本地实例快照与一键回滚；按实例配置“测试服自主调试审批策略”。

## Phase 4：多游戏横向扩展

- [ ] SteamCMD 通用游戏模块（按官方文档核验后接入实测过的游戏模板）。

## Phase 5：平台部署与插件开发流水线

- [ ] Linux systemd、Windows Service、Docker Compose 实测验收。
- [ ] 1Panel / 宝塔官方 DSH 联动部署指南与可选 DSH 前端 UI 扩展插件。
- [ ] 隔离测试服插件/模组代码构建、自动验证与正式服审批发布。
