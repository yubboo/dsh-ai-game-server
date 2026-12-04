# 项目开发规则

- 先核对需求与上游接口，再编码；不确定的外部接口先查官方文档。
- 保持 packages/<scope>/<package> 两层业务包布局，apps 仅装配服务。
- 只做任务相关改动，禁止改动其他项目。
- 手动控制和 AI 调用共享业务 API、审批和审计。
- 禁止给 AI 通用 shell、任意宿主机文件和 Docker Socket。
- 任何 Paper 安装都要验证 SHA-256；创建服务端前要求用户明确同意 EULA。
- 只有实测过的平台才能在文档中写成“支持”。
- 运行 pnpm test、pnpm typecheck、pnpm build，并如实记录结果。
