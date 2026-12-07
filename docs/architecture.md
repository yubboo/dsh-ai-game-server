# Architecture & Trust Boundaries

English | [中文](architecture.zh.md)

## Core Positioning

`dsh-ai-game-server` is an **independent, modular, local-first** game server automation platform that collaborates with external official DSH (DeepSeek Harness, local / 1Panel / Baota deployments) over standard MCP (Streamable HTTP):

- **Decoupled Business Core & AI Runtime**: The project neither forks nor pins DSH runtime upgrades. The control center exposes standard REST/SSE and an authenticated `/mcp` endpoint, so official DSH or other MCP clients can upgrade independently.
- **Isolated Game Processes**: All game servers are managed by an independent host Daemon; restarting or upgrading DSH or the control center does not disconnect online players.
- **Pluggable Multi-Game & Multi-Core Architecture**: Game modules mount onto the Daemon as Cordis plugins, publishing tool metadata (JSON Schema, risk levels, approval policies, timeouts, cancellation) discovered automatically by the UI and MCP bridge.

## Layers

1. **Contracts (`packages/contracts/core`)**: Shared tool descriptors (`ToolDescriptor`), risk levels (`read` / `low` / `medium` / `high`), strongly typed Control Center <-> Daemon WebSocket frames, task state machine, audit models, and five-category Minecraft core abstractions.
2. **Daemon Execution (`packages/execution/daemon`)**: Cordis plugin host providing `ToolRegistryService` (per-resource concurrency locks, timeouts, `AbortSignal` cancellation) and `ControlLinkService` (WebSocket registration, auto-reconnect, capability reporting, log/event streaming).
3. **Game Modules (`packages/games/*`)**:
   - `packages/games/minecraft`: Shared Minecraft runtime (Java detection, strict EULA enforcement, sandboxed path guards, streaming SHA-256 verification, JVM lifecycle, graceful `stdin` `stop`, log/crash inspection, health probes) plus a pluggable five-category core registry (`vanilla`, `plugin`, `modded`, `hybrid`, `proxy`).
   - Future games (e.g., SteamCMD titles) extend horizontally as independent `packages/games/<game>` plugins with zero changes to the control center or MCP layer.
4. **Control Center Core (`packages/control/api`)**: Local `node:sqlite` storage (`data/control.db`) split into `SqliteStore`, `NodeRegistry`, `TaskOrchestrator`, `DaemonHub`, `McpBridge`, and `HttpServer`, with no direct dependency on DSH packages.
   - **Read-only tools (`riskLevel === "read"`)**: Execute automatically and synchronously return Daemon results.
   - **State-changing tools**: Persist as `pending-approval`, dispatch to Daemon only after approval, and record full operational audit trails.
5. **External DSH Adapter (`packages/ai/dsh-adapter`)**: Native DSH plugin bundle and safe `cordis.patch.yml` generator for local, 1Panel, or Baota DSH deployments.
6. **Control Center UI (`packages/ui/control-center`)**: Four-column Bento Matrix React console backed by REST + SSE for nodes, instances, approvals, live logs, audit timeline, and one-click DSH/MCP patch export.

## Security & Approval

- Listens on loopback `127.0.0.1` by default with Bearer token authentication; non-loopback bindings require TLS.
- AI never receives a general shell, arbitrary host file access, or Docker Socket; all file/log/config access is confined to the instance sandbox directory.
- Minecraft instance creation requires explicit `eulaAccepted=true` from the user.
- Paper uses PaperMC Fill v3 with streaming SHA-256 verification; Vanilla verifies official Mojang manifest metadata and JAR SHA-1/size.
- All state and instance data remain strictly local (`data/control.db` + `data/instances/`).

## Upstream Verification Notes

- **PaperMC Fill v3 (2026-12-04)**: Uses `https://fill.papermc.io/v3/projects/paper` with an explicit `User-Agent`, selecting `STABLE` builds with SHA-256 verification and dynamic minimum Java checks.
- **DSH (2026-12-04)**: Official `deepseek-ai/deepseek-harness` (MIT, Developer Preview). Integrates via standard MCP Streamable HTTP and `cordis.patch.yml` without modifying DSH internals.
