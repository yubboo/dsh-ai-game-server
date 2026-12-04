import { describe, expect, it } from "vitest";
import { createDshMcpPatch } from "../src/index.js";

describe("dsh-adapter patch generator", () => {
  it("generates Streamable HTTP MCP patch for external official DSH", () => {
    const yaml = createDshMcpPatch({
      mcpUrl: "http://127.0.0.1:4310/mcp",
      token: "test-token",
    });
    expect(yaml).toContain("@deepseek-ai/dsh-mcp-client");
    expect(yaml).toContain("http://127.0.0.1:4310/mcp");
    expect(yaml).toContain("Bearer test-token");
    expect(yaml).not.toContain("- remove:");
  });

  it("can strip default host shell and fs tools for strict game-ops profiles", () => {
    const yaml = createDshMcpPatch({
      mcpUrl: "https://game.example.com/mcp",
      token: "prod-token",
      disableHostShellTools: true,
    });
    expect(yaml).toContain("- remove:");
    expect(yaml).toContain("@deepseek-ai/dsh-tool-bash");
    expect(yaml).toContain("@deepseek-ai/dsh-tool-fs");
  });
});
