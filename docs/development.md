# Development Conventions

English | [中文](development.zh.md)

- Keep business packages under `packages/<scope>/<package>` with scopes `contracts`, `execution`, `games`, `control`, `ai`, and `ui`.
- Keep `apps/*` limited to configuration loading, plugin mounting, and lifecycle wiring; business logic belongs in `packages/*`.
- **Decoupled Contracts & Games**: Never hardcode game-specific tools inside `packages/contracts/core`. Each game plugin registers its own tool metadata (`name`, `description`, `inputJsonSchema`, `riskLevel`, `requiresApproval`, `timeoutMs`, `cancellable`, `auditEvent`) via Cordis `ToolRegistryService`.
- **Unified Control Path**: Manual web operations and external DSH MCP calls share the same `TaskOrchestrator` business API, approval policy, and SQLite audit log.
- **Sandbox Boundaries**: All instance files, configs, and logs must pass sandbox path validation confined to `instancesDir/<instanceId>`. Never accept arbitrary host paths from AI.
- **Security Redlines**: Never grant AI a general shell, arbitrary host file permissions, or Docker Socket. Never infer or pre-check EULA. Always verify Paper SHA-256 before use.
- **Graceful Lifecycle**: Daemon Cordis plugins must cleanly release child processes (sending `stop\n` to Minecraft `stdin` before timeout kill), timers, and connections on `dispose`.
- **Local-First Storage**: All control databases (`node:sqlite`) and instance files live locally under `data/`.
- **Honest Verification & Bilingual Docs**: Only document tested cores/platforms as supported. Run `pnpm test`, `pnpm typecheck`, and `pnpm build`, verify UI changes in the built-in browser, and maintain bilingual `*.md` / `*.zh.md` documentation.
