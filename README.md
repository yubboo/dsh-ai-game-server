# AI 游戏服务器自动化平台

全新独立的 TypeScript + React + pnpm monorepo。第一阶段目标是在本机打通控制中心、Daemon、Paper 工具和 DSH 工具调用。

当前状态：工程正在实现中。明确标为“计划”的能力尚不可用。

## 环境

- Node.js 24.9 或更新版本（DSH 0.2.2-rc.5 的要求）
- pnpm 11
- Java：按选择的 Paper / Minecraft 版本匹配
- DSH：通过官方 TypeScript SDK 独立运行，使用项目专用 DSH Home

## 启动

PowerShell 中执行 pnpm install、pnpm dev。默认仅监听 127.0.0.1，不要把控制中心端口直接暴露到公网。

也可以双击项目根目录的 `启动游戏服务器.bat` 打开菜单，主要逻辑在 `scripts/launcher.ps1`。依赖安装使用锁文件，并复用已有依赖；启动前会避开已占用的本地端口。GitHub 推送/拉取会先确认，拉取只允许无本地改动时快进更新，不会强制覆盖。当前仓库是空仓库，第一次需要先用菜单推送建立源码。

## DSH 模型配置

项目使用独立的 `data/dsh-home`，不会读取或修改用户原有 DSH 配置。在另一个 PowerShell 窗口中从项目根目录运行：

```powershell
$env:DSH_HOME = Join-Path $PWD 'data\dsh-home'
pnpm --filter @ai-game-server/dsh-adapter exec dsh --profile web --no-open
```

在打开的 DSH 页面配置模型后，返回控制中心开始对话。首次对话会由官方 SDK 启动 DSH `sdk` Profile；当前尚未配置的模型凭据不会由项目自动生成。

## 目录

- apps/control-center：控制中心装配入口。
- apps/daemon：Daemon 装配入口。
- packages/contracts/core：各端共享类型与输入校验。
- packages/control/api：节点、任务、审批、事件、业务 API 与 MCP 端点。
- packages/execution/daemon：Cordis 宿主、节点注册与受控工具执行。
- packages/games/minecraft-paper：Paper 版本解析、下载、实例与健康检查。
- packages/ai/dsh-adapter：官方 DSH SDK、Profile patch 与 MCP 桥。
- packages/ui/control-center：React 管理界面。

## 安全边界

AI 不获得通用 shell、宿主机任意文件权限或 Docker Socket 权限。游戏操作走类型化工具；变更任务需要审批；创建 Paper 实例还要求用户明确确认 EULA。远程连接应由 Daemon 主动建立，并使用 TLS 与独立令牌。

## 尚未实现

SteamCMD、Windows Service、Linux systemd、Docker / Compose、1Panel、宝塔、插件/模组开发流水线、无人值守自动修复仍在后续阶段。本机 Windows 测试不等于已验证 Windows Server、Linux 或面板部署。
