import { access, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { createDshMcpPatch } from "../src/index.js";

const pkgRoot = fileURLToPath(new URL("..", import.meta.url));
const repoRoot = fileURLToPath(new URL("../../../..", import.meta.url));

describe("dsh-adapter bundle & patch generator", () => {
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

  it("validates DSH bundle manifests for both GitHub root and local adapter directory installs", async () => {
    for (const dir of [repoRoot, pkgRoot]) {
      const pkg = JSON.parse(await readFile(resolve(dir, "package.json"), "utf8")) as {
        engines?: { dsh?: string };
        dsh?: { bundle?: { patch?: string } };
        dependencies?: Record<string, string>;
      };
      expect(pkg.engines?.dsh).toBeTruthy();
      expect(pkg.dsh?.bundle?.patch).toBe("./cordis.patch.yml");
      // Must have zero workspace:* dependencies so DSH pnpm installer can install directly from GitHub or local dir.
      for (const depVersion of Object.values(pkg.dependencies ?? {})) {
        expect(depVersion.startsWith("workspace:")).toBe(false);
      }
      await expect(access(resolve(dir, "cordis.patch.yml"))).resolves.toBeUndefined();
    }
  });
});
