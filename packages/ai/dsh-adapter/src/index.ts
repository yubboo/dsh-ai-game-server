import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { DeepSeekHarness } from "@deepseek-ai/dsh-sdk-client";

export interface DshGatewayOptions {
  dshHome: string;
  patchFile: string;
  mcpUrl: string;
  token: string;
  provider?: string;
  model?: string;
}

export interface DshChatResult {
  sessionId: string;
  response: string;
  finishReason: string | null;
}

export function createDshMcpPatch(mcpUrl: string, token: string): string {
  const quote = (value: string) => JSON.stringify(value);
  return [
    "- insert:",
    "    - id: ai-game-server-mcp",
    "      name: '@deepseek-ai/dsh-mcp-client'",
    "      config:",
    "        serverName: ai_game_server",
    "        transport: streamable-http",
    "        url: " + quote(mcpUrl),
    "        headers:",
    "          Authorization: " + quote("Bearer " + token),
    "        failOnStartupError: true",
    "        startupTimeoutMs: 15000",
    "        toolCallTimeoutMs: 300000",
    "        reconnect:",
    "          enabled: true",
    "          initialDelayMs: 500",
    "          maxDelayMs: 30000",
    "          maxAttempts: 10",
    "",
  ].join("\n");
}

export class DshGateway {
  private harness: DeepSeekHarness | undefined;
  private ready = false;

  constructor(private readonly options: DshGatewayOptions) {}

  status() {
    return {
      available: true,
      started: this.ready,
      profile: "sdk",
      runtimeVersion: "0.2.2-rc.5",
      home: this.options.dshHome,
    };
  }

  async start(): Promise<void> {
    await this.ensureStarted();
  }

  async chat(message: string, sessionId?: string): Promise<DshChatResult> {
    await this.start();
    const result = await this.harness!.run(message, sessionId ? { sessionId } : undefined);
    return {
      sessionId: result.sessionId,
      response: result.finalResponse,
      finishReason: result.finishReason,
    };
  }

  async close(): Promise<void> {
    if (!this.harness) return;
    await this.harness.close();
    this.harness = undefined;
    this.ready = false;
  }

  private async ensureStarted(): Promise<void> {
    if (this.harness) return;
    await mkdir(dirname(this.options.patchFile), { recursive: true });
    await mkdir(this.options.dshHome, { recursive: true });
    await writeFile(this.options.patchFile, createDshMcpPatch(this.options.mcpUrl, this.options.token), "utf8");

    const harness = new DeepSeekHarness({
      profile: "sdk",
      initializeTimeoutMs: 60_000,
      dshHome: this.options.dshHome,
      patches: [this.options.patchFile],
      ...(this.options.provider ? { provider: this.options.provider } : {}),
      ...(this.options.model ? { model: this.options.model } : {}),
    });
    this.harness = harness;
    try {
      await harness.start();
      this.ready = true;
    } catch (error) {
      await harness.close().catch(() => {});
      this.harness = undefined;
      throw error;
    }
  }
}
