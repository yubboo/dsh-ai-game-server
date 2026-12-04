import { describe, expect, it } from "vitest";
import { createDshMcpPatch } from "../src/index.js";

describe("DSH profile adapter", () => {
  it("creates an SDK profile patch for the authenticated MCP endpoint", () => {
    const patch = createDshMcpPatch("https://control.example/mcp", "secret-token");
    expect(patch).toContain("name: '@deepseek-ai/dsh-mcp-client'");
    expect(patch).toContain("transport: streamable-http");
    expect(patch).toContain('"https://control.example/mcp"');
    expect(patch).toContain('"Bearer secret-token"');
  });

  it("escapes YAML string values", () => {
    const patch = createDshMcpPatch("http://127.0.0.1:4310/mcp?label=\"x\"", "token");
    expect(patch).toContain("\\\"x\\\"");
  });
});
