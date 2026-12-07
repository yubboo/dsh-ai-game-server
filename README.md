# DSH AI Game Server Automation Platform (`dsh-ai-game-server`)

English | [中文](README.zh.md)

An independent, modular, local-first game server automation platform. It connects to external official **DSH (DeepSeek Harness, local / 1Panel / Baota deployments)** via standard MCP (Streamable HTTP), allowing AI to assist with server provisioning, log troubleshooting, configuration maintenance, and operational auditing within strict security boundaries.

## Key Features

- **Decoupled Business Core & AI Runtime**: The control center does not embed or pin DSH upgrades; game processes are hosted by an independent host Daemon so DSH or panel restarts do not disconnect online players.
- **Plugin-Based Game Modules**: Built on Cordis. New game modules mounted under `packages/games/<game>` are automatically discovered by the web UI and MCP endpoint.
- **Unified Minecraft Multi-Core Model**: Abstracts `vanilla`, `plugin`, `modded`, `hybrid`, and `proxy` categories. Paper (Fill v3 + streaming SHA-256 verification) and Mojang Vanilla manifest/verification code are integrated (real server runtime verification pending).
- **Pure Local Storage**: Control center state is persisted via Node 24 built-in `node:sqlite` (`data/control.db`); instance files live under `data/instances/`.
- **Strict Security Redlines**: No general shell, no arbitrary host file access, and no Docker Socket. Read-only tools execute automatically; state-changing operations require human approval and full audit logging. Minecraft creation requires explicit user EULA consent. See [SAFETY.md](SAFETY.md).

## Requirements

- Node.js >= 24.9.0 (uses built-in `node:sqlite`)
- pnpm 11
- Java: detected dynamically based on the selected Minecraft version

## Quick Start

```powershell
pnpm install
pnpm dev
```

By default, the control center listens only on `127.0.0.1:24310` (hosting Web UI, REST API, SSE, MCP, and Daemon WebSocket on a single port; Vite dev HMR uses `5173` only during frontend development). On Windows you can also double-click `启动游戏服务器.bat`.

## Connecting to Official DSH (Local / 1Panel / Baota)

Open **Plugins -> Add Plugin** in official DSH:

1. **GitHub Repository URL**:
   `https://github.com/yubboo/dsh-ai-game-server`
2. **Local Directory Path** (for local development):
   `E:\dsh-ai-game-server\packages\ai\dsh-adapter` or repository root `E:\dsh-ai-game-server`

Configure `GAME_CONTROL_TOKEN` (printed on control center startup and stored in `data/control.token`) and optional `DSH_GAME_MCP_URL` (default `http://127.0.0.1:24310/mcp`), or copy the generated `cordis.patch.yml` from the control center UI.

## Repository Layout

- `apps/control-center`: Control center assembly entrypoint.
- `apps/daemon`: Host Daemon assembly entrypoint (mounts game plugins).
- `packages/contracts/core`: Tool descriptors, risk levels, typed WS protocol, and domain models.
- `packages/execution/daemon`: Cordis plugin host, tool registry, and control center link.
- `packages/games/minecraft`: Shared Minecraft runtime, five-category core registry, Paper & Vanilla cores.
- `packages/control/api`: `node:sqlite` store, task/approval orchestrator, dynamic MCP Server, REST/SSE.
- `packages/ai/dsh-adapter`: Official DSH native plugin & safe Profile Patch generator.
- `packages/ui/control-center`: Four-column Bento Matrix React control center UI.
