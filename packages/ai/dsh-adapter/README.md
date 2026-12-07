# @dsh-ai-game-server/dsh-adapter

English | [中文](README.zh.md)

Native DSH (DeepSeek Harness) plugin bundle (`dsh.bundle`) for game server automation, workbench UI, settings page, and MCP integration.

## Installing in Official DSH (GitHub or Local Directory)

Open **Plugins -> Add Plugin** in official DSH:

### 1. GitHub Repository URL (recommended for local / 1Panel / Baota DSH)

```text
https://github.com/yubboo/dsh-ai-game-server
```

### 2. Local Directory Path (for local development)

```text
E:\dsh-ai-game-server\packages\ai\dsh-adapter
```

Or install from the repository root `E:\dsh-ai-game-server`.

> CLI alternative: `dsh plugin --profile web add E:\dsh-ai-game-server\packages\ai\dsh-adapter`

## Connection Configuration

When connecting to the standalone control center via `@deepseek-ai/dsh-mcp-client`, the plugin reads:

- `DSH_GAME_MCP_URL`: Control center MCP endpoint (default `http://127.0.0.1:24310/mcp`).
- `GAME_CONTROL_TOKEN`: Control center Bearer token (printed on startup or stored in `data/control.token`).

`failOnStartupError: false` is configured by default so DSH starts normally even if the token is unset or the control center is offline.
