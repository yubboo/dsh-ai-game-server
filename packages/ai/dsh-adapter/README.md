# @dsh-ai-game-server/dsh-adapter

面向外部官方 **DSH（DeepSeek Harness）** 的零依赖 MCP 接入插件包（`dsh.bundle`）。

## 在 DSH 中安装（不含 npm，支持 GitHub 与本地目录）

打开 DSH 的 **「插件管理 → 添加插件」** 弹窗：

### 1. GitHub 仓库地址安装（推荐，适用于本机 / 1Panel / 宝塔部署的 DSH）
在输入框填入仓库地址（需先将当前代码推送到 GitHub）：

```text
https://github.com/yubboo/dsh-ai-game-server
```

### 2. 本地目录路径安装（适用于本机开发调试）
在输入框直接填入本插件目录（无 `workspace:*` 外部依赖，可直接被 DSH 的 pnpm 安装器加载）：

```text
E:\ai-game-server\packages\ai\dsh-adapter
```

或者直接填仓库根目录 `E:\ai-game-server`。

> 也可以通过 CLI 安装：`dsh plugin --profile web add E:\ai-game-server\packages\ai\dsh-adapter`

## 连接配置

插件默认通过 `@deepseek-ai/dsh-mcp-client` 连接 `http://127.0.0.1:24310/mcp`，并读取以下环境变量：

- `DSH_GAME_MCP_URL`：控制中心 MCP 地址（默认 `http://127.0.0.1:24310/mcp`；1Panel/远程部署可设为你的反代地址）
- `GAME_CONTROL_TOKEN`：控制中心 Bearer 访问令牌（本机启动控制中心后会打印或保存在 `data/control.token`）

未配置令牌或控制中心未启动时，插件已设置 `failOnStartupError: false`，**不会影响 DSH 正常启动**。
