# 开发约定

[English](development.md) | 中文

- 业务包放在 `packages/<scope>/<package>`；scope 为 `contracts`、`execution`、`games`、`control`、`ai`、`ui`。
- `apps/*` 仅做配置读取、插件挂载与生命周期装配；业务逻辑留在 `packages/*`。
- **契约与游戏解耦**：`packages/contracts/core` 不写死具体游戏工具；每个游戏插件通过 Cordis `ToolRegistryService` 声明自己的工具元数据（`name`、`description`、`inputJsonSchema`、`riskLevel`、`requiresApproval`、`timeoutMs`、`cancellable`、`auditEvent`）。
- **手动与 AI 同源**：网页手动操作与外部 DSH MCP 调用走同一个 `TaskOrchestrator` 业务 API、审批策略与 SQLite 审计日志。
- **沙箱边界**：所有实例文件、配置和日志读写必须通过沙箱路径校验并限制在配置的 `instancesDir/<instanceId>` 内，禁止 AI 传入任意宿主机路径。
- **安全红线**：禁止给 AI 通用 shell、任意宿主机文件权限或 Docker Socket；EULA 不能由模型推断或默认勾选；Paper 安装必须校验 SHA-256。
- **优雅生命周期**：Daemon 的 Cordis 插件在 `dispose` 时必须优雅释放进程（Minecraft 优先向 `stdin` 发送 `stop\n`，超时再终止）、定时器与连接。
- **纯本地存储**：首阶段所有数据库（`node:sqlite`）和实例文件全部存储在本地 `data/` 目录。
- **如实记录与双语文档**：只有实测过的核心与平台才在文档中写成“支持”；每次改动运行 `pnpm test`、`pnpm typecheck`、`pnpm build`，前端改动需在内置浏览器实机验收，对外文档同步维护 `*.md` 与 `*.zh.md`。
