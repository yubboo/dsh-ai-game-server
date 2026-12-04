# 阶段计划与验收

## 当前进度（2026-12-04）

- Phase 0 已完成：Windows 本地依赖安装、类型检查、测试和前端生产构建均通过。
- Phase 1 的本机基础链路已通过冒烟检查：控制中心健康检查、静态页面、Daemon 注册与在线心跳、错误令牌拒绝、变更任务审批/拒绝；持久化另有重载测试。断线重连和进程重启后的端到端恢复仍待验收。
- Paper 已按 Fill v3 查询当前 `26.3` STABLE 构建，Paper 环境工具能返回官方 Java 最低版本；本机未检测到 Java，因此没有创建或启动实例，也没有写入 EULA。
- DSH 0.2.2-rc.5 的 Windows CLI 与 SDK 子进程均能启动；SDK 初始化时 MCP Profile 握手通过。由于独立 DSH Home 尚无用户模型凭据，未发起真实模型对话。
- SteamCMD、Linux、Windows Server、容器与面板部署均未实现或验收。

## Phase 0：独立工程骨架

- [x] 建立 pnpm workspace，业务包位于 packages/<scope>/<package>。
- [x] 加入严格 TypeScript、React、Cordis 宿主、中文开发约定。
- [x] 固定并记录 Node / pnpm / DSH / Paper API 前提、许可和版本。
- [x] 依赖安装、构建、类型检查和测试通过。

验收：Windows PowerShell 安装、构建、测试通过；不改动 E: 上其他项目或系统配置。

## Phase 1：控制中心与 Daemon

- [x] Daemon 主动注册、心跳、令牌保护连接与断线重连（注册/心跳已实测；断线重连仍待故障注入验收）。
- [x] 控制中心展示在线节点，持久化节点、任务、审批和事件。
- [x] 工具有类型化输入输出、运行时 schema、超时和审计记录。
- [x] UI 与 DSH MCP 共用同一个业务 API（DSH MCP 启动握手已实测）。
- [x] 变更先待审批，批准后下发（拒绝路径已实测；批准路径尚未执行真实实例操作）。

验收：本机注册成功、错误令牌返回 401、审批拒绝及存储层重载已验证；断线重连和运行进程重启恢复仍待验证。

## Phase 2：Paper 开服闭环

- [ ] 检查 Java 可用性及与 Paper 版本的兼容性。
- [ ] PaperMC Fill v3 查询指定版本 STABLE 构建。
- [ ] 按上游 SHA-256 校验 jar。
- [ ] 明确 EULA 确认后创建实例。
- [ ] 启动、收集日志、探测就绪、检查存活、停止。

验收：临时目录和测试桩覆盖 API 错误、哈希错误、未确认 EULA、启动失败、健康探测；真实下载/启动由用户主动发起。

## Phase 3：DSH

- [ ] SDK/runtime 同版本锁定。
- [ ] 官方 SDK stdio JSON-RPC 驱动 SDK Profile。
- [ ] Profile patch 添加受认证 MCP Streamable HTTP 桥。
- [ ] 一轮真实模型调用完成只读 Paper 检测，变更等待审批。
- [ ] Windows 原生 Node 与 Linux 实机分别验收。

验收：模型、SDK 事件、MCP 工具、业务 API、Daemon 执行与结果可追踪；缺密钥时明确失败，不伪报成功。

## Phase 4：SteamCMD

- [ ] 核验官方 SteamCMD 安装方法、游戏和平台边界。
- [ ] 管理游戏 ID、下载目录、登录方式、进度与启动参数。
- [ ] 处理凭据最小权限和审批。

验收：仅承诺实测过的游戏模板。

## Phase 5：平台部署与运维

- [ ] Linux systemd、Windows Service、Docker / Compose。
- [ ] 1Panel / 宝塔 Compose 包与反向代理说明。
- [ ] 调度、备份、通知、自动修复和回滚。
- [ ] 分平台安装、升级、卸载、恢复。

验收：Ubuntu/Debian、Windows Server、Compose 分别实测；面板只对实测版本标记支持。

## Phase 6：插件与模组流水线

- [ ] 模板、依赖锁定、隔离构建与测试。
- [ ] 测试服、正式服审批、备份回滚。
- [ ] Cordis 插件 API 与版本兼容规则。

验收：隔离工作区构建，发布前测试、人工审批和可恢复备份。
