# 开发约定

- 业务包放在 packages/<scope>/<package>；scope 可为 control、execution、games、ai、ui、contracts。
- apps 仅装配服务与管理生命周期；业务逻辑留在 packages。
- 手动调用和 DSH MCP 调用走同一个业务 API，不复制权限或游戏逻辑。
- 每个工具声明 schema、审批要求、超时、取消行为和审计事件。
- 文件写入必须被限制在配置的实例根目录；AI 不能传系统任意路径。
- EULA 不能由模型推断，也不能默认勾选。
- 没有实测的平台不写成“支持”。
- DSH 升级先更新上游核验记录，再改依赖并执行兼容检查。
