# 架构与信任边界

## 分层

1. 控制中心提供浏览器 API、节点台账、持久化任务、审批、事件、DSH 会话和 MCP HTTP 端点。
2. Daemon 主动连接控制中心。本机用 Cordis Context 装配守护服务和游戏适配器插件，仅执行有限的类型化工具。
3. Paper 适配器拥有版本解析、下载校验、启动参数、进程状态和健康探测。
4. DSH 是独立 Harness 进程。本项目通过官方 TypeScript SDK 的 stdio JSON-RPC、SDK Profile 和有序 patch 接入；工具经 MCP Streamable HTTP 转发到控制中心。
5. React 管理页和 DSH 工具共用同一业务 API、权限、任务和事件。UI 不直接连接 Daemon。

## 安全与审批

- 初期仅绑定回环地址并要求 Bearer 令牌；Daemon 使用同一项目令牌主动连接。
- 远程部署必须用 HTTPS/WSS 或 TLS 反向代理。公网部署、轮换令牌、节点身份密钥和设备配对需后续完成。
- MCP 只提供列举、环境检测、Paper 创建、启动与健康检查等能力；不提供任意 shell 或系统路径读写。
- 变更操作先持久化任务和审计事件，待用户审批后才发给 Daemon。
- 创建 Paper 要求明确传入 eulaAccepted=true，页面显示 Mojang EULA 链接。未确认一律拒绝。
- 只用 PaperMC Fill v3，下载后核验服务端提供的 SHA-256。
- 单控制中心文件存储用于第一阶段，不支持多副本并发写入。

## DSH 上游核验（2026-12-04）

- 官方仓库：DeepSeek AI deepseek-harness；仓库许可 MIT。
- 官方 README 标注 Developer Preview，可能出现破坏性兼容变更。
- 官方 TypeScript 包 @deepseek-ai/dsh-sdk-client 通过 stdio JSON-RPC 驱动独立 DSH 子进程，公开 DeepSeekHarness、run、close，并支持 profile 与有序 patch。
- 版本策略：固定 @deepseek-ai/dsh-sdk-client 0.2.2-rc.5，依赖同版本 @deepseek-ai/dsh。npm latest 是旧版 0.0.1-rc.1；next 是 0.2.2-rc.5。选择 next 是锁定 RC，不称稳定版。
- DSH 0.2.2-rc.5 声明 Node >=24.9.0；本机 v24.15.0 满足。
- 接入策略：SDK Profile + Cordis patch 配置官方 @deepseek-ai/dsh-mcp-client，连接受令牌保护的本项目 MCP 端点；不重写 DSH Agent Loop。
- SDK initialize 默认 10 秒；本机 Windows 冷启动超过该值，项目连接器设置为 60 秒。SDK/MCP 初始化已在本机成功，未配置模型凭据前不运行模型对话。
- SDK 的 Windows 兼容性要用本机 Node 启动 DSH runtime 实测；不能仅由 npm 包存在推断 Windows Server / Linux 兼容。各平台仍需独立验收。
- DSH 模型供应商与凭据由专用 DSH Home 管理；本项目不读取或更改用户原有 DSH 配置。

核验源：官方 DSH GitHub、TypeScript SDK README、架构文档和 npm registry。SDK README：https://github.com/deepseek-ai/deepseek-harness/tree/master/packages/sdk/client

## Paper 上游核验（2026-12-04）

- PaperMC 官方文档要求 Fill 下载请求带有效 User-Agent。
- 旧 api.papermc.io/v2 不再使用。Fill v3 返回 STABLE 构建与下载 URL、SHA-256。
- Paper Java 要求随游戏版本变化；启动前检测 Java 版本并按版本核对，不假设固定 Java。
- 第一阶段只支持显式选择版本的 Paper Java Server；不自动安装 Java、不改防火墙、不配置 DNS 或公网访问。

核验源：PaperMC 官方 Getting Started 与 Downloads Service：
https://docs.papermc.io/paper/getting-started/
https://docs.papermc.io/misc/downloads-service/

## Cordis 与部署

Daemon 以 Cordis Context 为根，插件 Fiber 拥有资源生命周期；关闭时释放连接、进程和监听器。Cordis 是本项目业务宿主；DSH 自己的 Cordis 树只由上游 Profile/patch/MCP seam 扩展。

首阶段仅源码开发。后续依次验证 Windows 本地、Linux systemd、Windows Server Service、Docker Compose。1Panel 与宝塔先作为 Compose / 反代部署规划，不是运行依赖。只有实际验收过的平台才能标为“支持”。
