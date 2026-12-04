import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

export interface DshPatchOptions {
  mcpUrl: string;
  token: string;
  serverName?: string;
  /**
   * 为 true 时在生成补丁中显式移除 DSH 默认宿主机 shell/任意文件工具，
   * 确保游戏运维专用 Profile 严格遵守最小权限边界。
   */
  disableHostShellTools?: boolean;
}

const HOST_SHELL_PLUGINS = [
  "@deepseek-ai/dsh-tool-bash",
  "@deepseek-ai/dsh-tool-bash-persistent",
  "@deepseek-ai/dsh-tool-pwsh",
  "@deepseek-ai/dsh-tool-pwsh-persistent",
  "@deepseek-ai/dsh-tool-fs",
  "@deepseek-ai/dsh-tool-fs-search",
  "@deepseek-ai/dsh-tool-str-replace-editor",
];

export function createDshMcpPatch(options: DshPatchOptions): string {
  const quote = (value: string) => JSON.stringify(value);
  const lines: string[] = [
    "# 适用于官方 DSH（本机 / 1Panel / 宝塔部署）的 MCP 安全接入补丁",
    "- insert:",
    "    - id: dsh-ai-game-server-mcp",
    "      name: '@deepseek-ai/dsh-mcp-client'",
    "      config:",
    `        serverName: ${options.serverName ?? "dsh_ai_game_server"}`,
    "        transport: streamable-http",
    `        url: ${quote(options.mcpUrl)}`,
    "        headers:",
    `          Authorization: ${quote("Bearer " + options.token)}`,
    "        failOnStartupError: false",
    "        startupTimeoutMs: 15000",
    "        toolCallTimeoutMs: 300000",
    "        reconnect:",
    "          enabled: true",
    "          initialDelayMs: 500",
    "          maxDelayMs: 30000",
    "          maxAttempts: 10",
  ];

  if (options.disableHostShellTools) {
    lines.push("- remove:");
    for (const pluginName of HOST_SHELL_PLUGINS) {
      lines.push(`    - name: '${pluginName}'`);
    }
  }

  lines.push("");
  return lines.join("\n");
}

export async function writeDshMcpPatch(patchFile: string, options: DshPatchOptions): Promise<string> {
  const content = createDshMcpPatch(options);
  await mkdir(dirname(patchFile), { recursive: true });
  await writeFile(patchFile, content, "utf8");
  return content;
}
