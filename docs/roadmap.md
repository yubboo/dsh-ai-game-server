# Roadmap & Acceptance

English | [中文](roadmap.zh.md)

## Phase 0 & 1: Decoupled Foundation & Core Loop (Current)

- [ ] **Contracts & Protocol (`packages/contracts/core`)**: Shared tool metadata, risk levels (`read`/`low`/`medium`/`high`), typed WS frames, task state machine (with restart recovery & cancellation), and five-category Minecraft core models (`vanilla` / `plugin` / `modded` / `hybrid` / `proxy`).
- [ ] **Cordis Daemon Host (`packages/execution/daemon`)**: `ToolRegistryService` (plugin registration, resource locks, timeouts, `AbortSignal`) and `ControlLinkService` (registration, capability sync, auto-reconnect, log streaming).
- [ ] **Minecraft Plugin & Paper Core (`packages/games/minecraft`)**: Shared runtime, five-category registry, and Paper core (Fill v3, streaming SHA-256, graceful `stdin` `stop`, `dispose` cleanup, log & sandboxed config inspection).
- [ ] **Control Center Core (`packages/control/api`)**: Local `node:sqlite` persistence, zombie task recovery, synchronous read-only execution, approval workflow for mutations, dynamic MCP Server, and SSE streams.
- [ ] **DSH Adapter & Control Center UI (`packages/ai/dsh-adapter` + `packages/ui/control-center`)**: Safe `cordis.patch.yml` generation, native DSH workbench/settings plugin, and four-column Bento Matrix control center UI.

## Phase 2: Minecraft Multi-Category Cores

- [ ] Vanilla official manifest integration code completed; pending real-server runtime verification after explicit EULA confirmation.
- [ ] Plugin category expansion (Purpur / Folia).
- [ ] Modded category (Fabric / NeoForge / Forge).
- [ ] Proxy category (Velocity).

## Phase 3: Autonomous Troubleshooting & Ecosystem

- [ ] Mod/plugin search, compatibility checks, and controlled installation (Modrinth / Hangar).
- [ ] Sandboxed instance config editing with automatic pre-write backups.
- [ ] Structured `crash-reports/` extraction and log search.
- [ ] Local instance snapshots and one-click rollback; per-instance approval policies for test servers.

## Phase 4: Multi-Game Horizontal Expansion

- [ ] Generic SteamCMD game module with verified official game templates.

## Phase 5: Deployment & Plugin Dev Pipeline

- [ ] Verified Linux systemd, Windows Service, and Docker Compose deployments.
- [ ] 1Panel / Baota official DSH integration guides.
- [ ] Isolated test-server build, automated verification, and approval-gated production promotion.
