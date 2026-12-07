# DSH AI 游戏服务器自动化平台 (`dsh-ai-game-server`)

[English](README.md) | 中文

独立、模块化、纯本地存储的游戏服务器自动化运维底座。通过标准 MCP（Streamable HTTP）对接外部官方 **DSH（DeepSeek Harness，支持本机、1Panel、宝塔部署）**，让 AI（大肥鱼）在严格安全边界下协助完成开服、读日志排障、配置维护与运维审计。

## 核心特点

- **业务与 AI 基座彻底解耦**：控制中心不内嵌托管 DSH，官方 DSH 自由升级不影响业务模块；游戏进程由宿主机独立 Daemon 托管，DSH 或面板重启不掉线。
- **插件化游戏模块**：Daemon 基于 Cordis 构建，新游戏模块只需在 `packages/games/<game>` 中作为插件挂载即可自动被网页与 MCP 发现。
- **Minecraft 全分类抽象**：内置原版端（`vanilla`）、插件端（`plugin`）、模组端（`modded`）、混合端（`hybrid`）、群组端（`proxy`）统一模型；Paper 已有 Fill v3 + 流式 SHA-256 实现，Vanilla 官方清单与下载校验代码已接入，真实服务端环境仍待实测。
- **纯本地存储**：控制中心状态使用 Node 24 内置 `node:sqlite` 存在 `data/control.db`，实例数据存在 `data/instances/`。
- **安全红线**：无通用 shell、无宿主机任意文件读写、无 Docker Socket；只读工具自动执行返回结果，变更工具落库审批与审计；Minecraft 创建强制显式 EULA 确认。详见 [SAFETY.zh.md](SAFETY.zh.md)。

## 环境要求

- Node.js >= 24.9.0（使用内置 `node:sqlite`）
- pnpm 11
- Java：按所选 Minecraft 版本动态检测

## 快速启动

```powershell
pnpm install
pnpm dev
```

默认仅监听 `127.0.0.1:24310`（控制中心单端口同时托管网页、API、MCP 与 Daemon 通道；仅前端热更新开发时才额外使用 `5173`）。也可以双击根目录的 `启动游戏服务器.bat`。

## 接入外部官方 DSH（本机 / 1Panel / 宝塔）

打开官方 DSH 的 **「插件管理 → 添加插件」** 弹窗（支持以下两种安装方式，暂未发布 npm 包）：

1. **GitHub 仓库地址安装**（将代码推送到 GitHub 后即可直接填写）：
   `https://github.com/yubboo/dsh-ai-game-server`
2. **本地目录路径安装**（本机开发可直接填写）：
   `E:\dsh-ai-game-server\packages\ai\dsh-adapter` 或仓库根目录 `E:\dsh-ai-game-server`

安装后在 DSH 环境中配置 `GAME_CONTROL_TOKEN`（控制中心启动时打印，保存在 `data/control.token`）以及可选的 `DSH_GAME_MCP_URL`（默认 `http://127.0.0.1:24310/mcp`），或在控制中心界面复制生成的 `cordis.patch.yml` 覆盖配置。

## 目录结构

- `apps/control-center`：控制中心装配入口。
- `apps/daemon`：宿主机 Daemon 装配入口（挂载游戏插件）。
- `packages/contracts/core`：通用工具契约、风险分级、强类型 WS 协议与领域模型。
- `packages/execution/daemon`：Cordis 插件宿主、工具注册表与控制中心链路。
- `packages/games/minecraft`：通用 Minecraft 运行时、五大类核心注册表与 Paper / Vanilla 核心实现。
- `packages/control/api`：`node:sqlite` 持久化、任务与审批编排、动态 MCP Server、REST/SSE。
- `packages/ai/dsh-adapter`：面向外部官方 DSH 的原生插件与安全 Profile Patch 生成器。
- `packages/ui/control-center`：四栏指挥中心 + Bento 矩阵 React 管理控制台。
