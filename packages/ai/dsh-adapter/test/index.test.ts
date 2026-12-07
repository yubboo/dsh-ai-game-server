import { access, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { GAME_SERVER_AGENT_PRESET } from "../src/host/agent-preset.js";
import { createDshMcpPatch } from "../src/index.js";
import { compareSemver, GitHubUpdateChecker } from "../src/update-checker.js";

const pkgRoot = fileURLToPath(new URL("..", import.meta.url));
const repoRoot = fileURLToPath(new URL("../../../..", import.meta.url));

describe("dsh native plugin & bundle", () => {
  it("generates fallback Streamable HTTP MCP patch if needed", () => {
    const yaml = createDshMcpPatch({
      mcpUrl: "http://127.0.0.1:24310/mcp",
      token: "test-token",
      disableHostShellTools: true,
    });
    expect(yaml).toContain("@deepseek-ai/dsh-mcp-client");
    expect(yaml).toContain("@deepseek-ai/dsh-tool-bash");
  });

  it("composes the game-server persona without loading a duplicate system-prompt service", () => {
    const presetPlugins = GAME_SERVER_AGENT_PRESET.plugins.map((plugin) => plugin.name);
    expect(presetPlugins).toContain("@deepseek-ai/dsh-persona");
    expect(presetPlugins).not.toContain("@deepseek-ai/dsh-system-prompt");
  });

  it("validates native DSH bundle + client manifests for GitHub root and local adapter directory installs", async () => {
    for (const dir of [repoRoot, pkgRoot]) {
      const pkg = JSON.parse(await readFile(resolve(dir, "package.json"), "utf8")) as {
        name: string;
        engines?: { dsh?: string };
        dsh?: {
          bundle?: { patch?: string };
          client?: { platform?: string; inject?: string[] };
        };
        dependencies?: Record<string, string>;
      };
      expect(pkg.engines?.dsh).toBeTruthy();
      expect(pkg.dsh?.bundle?.patch).toBe("./cordis.patch.yml");
      expect(pkg.dsh?.client?.platform).toBe("web");
      expect(pkg.dsh?.client?.inject).toContain("@deepseek-ai/dsh-client-ui-sidebar-right");
      for (const depVersion of Object.values(pkg.dependencies ?? {})) {
        expect(depVersion.startsWith("workspace:")).toBe(false);
      }
      await expect(access(resolve(dir, "cordis.patch.yml"))).resolves.toBeUndefined();
      await expect(access(resolve(dir, "lib/index.js"))).resolves.toBeUndefined();
      await expect(access(resolve(dir, "lib/client.js"))).resolves.toBeUndefined();

      const clientBundle = await readFile(resolve(dir, "lib/client.js"), "utf8");
      expect(clientBundle).toContain(`window.__ModuleLoader__.load`);
      expect(clientBundle).toContain(JSON.stringify(pkg.name));
      expect(clientBundle).toContain("sidebar.panellist");
      expect(clientBundle).toContain("settings.section");
      expect(clientBundle).toContain("sidebar.right.pane.tab");
      expect(clientBundle).toContain("plugins.detail.section");
      expect(clientBundle).toContain("data-sidebar-workspace-header");
      expect(clientBundle).not.toContain("sidebar.workspaces.header.action");
    }
  });

  it("compares semver and detects updates from GitHub releases or main package.json", async () => {
    expect(compareSemver("0.2.0", "0.1.0")).toBeGreaterThan(0);
    expect(compareSemver("0.1.0", "0.1.0")).toBe(0);
    expect(compareSemver("0.1.0-rc.1", "0.1.0")).toBeLessThan(0);

    const checkerFromRelease = new GitHubUpdateChecker({
      currentVersion: "0.1.0",
      fetcher: async () =>
        new Response(JSON.stringify({ tag_name: "v0.2.0", html_url: "https://github.com/yubboo/dsh-ai-game-server/releases/tag/v0.2.0" }), {
          status: 200,
        }),
    });
    const relStatus = await checkerFromRelease.check(true);
    expect(relStatus.updateAvailable).toBe(true);
    expect(relStatus.latestVersion).toBe("0.2.0");
    expect(relStatus.source).toBe("github-release");

    const seenUrls: string[] = [];
    const checkerFromMain = new GitHubUpdateChecker({
      currentVersion: "0.0.2",
      fetcher: async (url) => {
        const s = String(url);
        seenUrls.push(s);
        if (s.includes("/releases/latest")) return new Response("not found", { status: 404 });
        if (s.includes("/commits/main")) {
          return new Response(
            JSON.stringify({ sha: "28b2899abcdef1234567890", commit: { message: "release: v0.0.3" } }),
            { status: 200 },
          );
        }
        return new Response(JSON.stringify({ version: "0.0.3" }), { status: 200 });
      },
    });
    const mainStatus = await checkerFromMain.check(true);
    expect(mainStatus.updateAvailable).toBe(true);
    expect(mainStatus.latestVersion).toBe("0.0.3");
    expect(mainStatus.latestCommit).toBe("28b2899");
    expect(mainStatus.latestCommitMessage).toBe("release: v0.0.3");
    expect(mainStatus.source).toBe("github-main");
    expect(seenUrls.some((u) => u.includes("ref=28b2899abcdef1234567890"))).toBe(true);
  });

  it("loads built lib/index.js, registers 10 native tools, enforces EULA & DSH approval, and mounts webServer route", async () => {
    const mod = (await import(pathToFileURL(resolve(repoRoot, "lib/index.js")).href)) as {
      name: string;
      inject: string[];
      apply: (ctx: unknown, config?: unknown) => void;
    };
    expect(mod.name).toBe("dsh-ai-game-server");
    expect(mod.inject).toEqual(["tools", "webServer"]);

    const registeredTools: Array<{ name: string; execute: (args: unknown) => Promise<unknown> }> = [];
    const registeredRoutes: Array<{ kind: string; path: string }> = [];
    const registeredPresets: Array<{ id: string; name: string }> = [];
    let preExecuteListener: ((exec: unknown, next: () => Promise<unknown>) => Promise<unknown>) | undefined;

    const allowedRootProps = new Set(["effect", "on", "inject", ...mod.inject]);
    const rawMockCtx = {
      tools: {
        register(def: { name: string; execute: (args: unknown) => Promise<unknown> }) {
          registeredTools.push(def);
          return () => {};
        },
      },
      webServer: {
        register(route: { kind: string; path: string }) {
          registeredRoutes.push(route);
          return () => {};
        },
      },
      inject(deps: string[], cb: (scopedCtx: unknown) => void) {
        if (deps.includes("agentPresets")) {
          cb({
            agentPresets: {
              register(preset: { id: string; name: string }) {
                registeredPresets.push(preset);
                return () => {};
              },
            },
            effect(fn: () => unknown) {
              fn();
            },
          });
        }
      },
      effect(cb: () => unknown) {
        cb();
      },
      on(event: string, listener: (exec: unknown, next: () => Promise<unknown>) => Promise<unknown>) {
        if (event === "tools/pre-execute") preExecuteListener = listener;
        return () => {};
      },
    };
    const mockCtx = new Proxy(rawMockCtx, {
      get(target, prop, receiver) {
        if (typeof prop === "string" && !allowedRootProps.has(prop)) {
          throw new Error(`cannot get property "${prop}" without inject`);
        }
        return Reflect.get(target, prop, receiver);
      },
    });

    mod.apply(mockCtx);

    expect(registeredTools.map((t) => t.name)).toContain("minecraft_cores_list");
    expect(registeredTools.map((t) => t.name)).toContain("minecraft_logs_tail");
    expect(registeredTools.map((t) => t.name)).toContain("minecraft_files_read");
    expect(registeredTools.map((t) => t.name)).toContain("game_plugin_check_update");
    expect(registeredTools.length).toBe(11);
    expect(registeredRoutes).toHaveLength(1);
    expect(registeredRoutes[0]).toMatchObject({ kind: "prefix", path: "/api/dsh-game-server" });
    expect(registeredPresets).toHaveLength(1);
    expect(registeredPresets[0]).toMatchObject({ id: "game-server", name: "游戏服务器运维" });

    // Verify native DSH pre-execute approval & EULA guard
    expect(preExecuteListener).toBeDefined();
    const allowRead = await preExecuteListener!(
      { name: "minecraft_cores_list", arguments: {} },
      async () => ({ kind: "allow" }),
    );
    expect(allowRead).toEqual({ kind: "allow" });

    const denyNoEula = await preExecuteListener!(
      { name: "minecraft_instance_create", arguments: { instanceId: "s1", eulaAccepted: false } },
      async () => ({ kind: "allow" }),
    );
    expect((denyNoEula as { kind: string }).kind).toBe("deny");

    const askCreate = await preExecuteListener!(
      { name: "minecraft_instance_create", arguments: { instanceId: "s1", core: "paper", minecraftVersion: "1.21.4", eulaAccepted: true } },
      async () => ({ kind: "allow" }),
    );
    expect((askCreate as { kind: string }).kind).toBe("ask");
  });
});
