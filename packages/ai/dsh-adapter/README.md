# @dsh-ai-game-server/dsh-adapter

面向外部官方 **DSH（DeepSeek Harness）** 的极薄解耦接入包。

- 本项目**不内嵌、不锁定、不接管** DSH 基座升级；请直接通过官方方式或 **1Panel / 宝塔** 一键部署并维护最新官方 DSH。
- 使用本包生成的 `cordis.patch.yml` 将 `dsh-ai-game-server` 控制中心的 `/mcp`（Streamable HTTP）接入官方 DSH，并可选在游戏运维专用 Profile 中移除宿主机默认 shell / 任意文件读写工具。
