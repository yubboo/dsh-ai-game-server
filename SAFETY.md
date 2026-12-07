# Safety

English | [中文](SAFETY.zh.md)

## Experimental status

`dsh-ai-game-server` is experimental developer-preview software. It has not undergone a formal security audit and must not be treated as hardened or production-ready.

The platform downloads game server binaries, launches local JVM/game processes, exposes a local HTTP/MCP control surface, and executes approved operations proposed by AI agents. Misconfiguration, defects, malicious input, or untrusted mods/plugins may affect the host environment or game world data.

## Security boundaries & limitations

- No general-purpose host shell, arbitrary host filesystem access, or Docker Socket is exposed to AI tools.
- Instance file operations are restricted to the configured local instance sandbox directory.
- State-changing tools require explicit human approval and are recorded in the local SQLite audit log.
- Paper and Vanilla downloads enforce cryptographic hash verification (SHA-256 / SHA-1 + size) before use, and Minecraft instance creation requires explicit user consent to the Mojang EULA.
- Even correctly enforced sandboxes and approval prompts reduce risk rather than guarantee complete isolation.

## Responsible use

- Keep the control center bound to loopback (`127.0.0.1`) unless protected by TLS and strict network controls.
- Protect `data/control.token` and never expose it publicly.
- Back up game worlds and configuration files before applying AI-proposed changes or upgrades.
- Review every pending approval request and its parameters before approving execution.

## No warranty or liability

Use `dsh-ai-game-server` at your own risk. The software is provided "as is", without warranty of any kind. To the maximum extent permitted by applicable law, the authors and contributors are not responsible for data loss, server downtime, or any other harm arising from use of this project.
