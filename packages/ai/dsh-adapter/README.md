# DSH Profile / Bundle 适配

此包只对接 DeepSeek Harness 官方 SDK，不重写 Agent Loop。

- SDK 会启动同版本 DSH 子进程，并使用内置 sdk Profile。
- 应用在 data/dsh-profile.patch.yml 写入受令牌保护的 MCP URL，再通过 SDK patches 选项叠加。
- cordis.patch.yml 是可安装 Bundle 的模板。独立使用时需设置 GAME_CONTROL_TOKEN 与 AI_GAME_SERVER_MCP_URL。
- 游戏 MCP 工具仍调用控制中心相同 API，由控制中心执行权限审批与审计。
