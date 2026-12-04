import { describe, expect, it } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach } from "vitest";
import { startControlCenter } from "../src/server.js";

let dataDir: string | undefined;
let center: Awaited<ReturnType<typeof startControlCenter>> | undefined;

afterEach(async () => {
  if (center) await center.close();
  if (dataDir) await rm(dataDir, { recursive: true, force: true });
  center = undefined;
  dataDir = undefined;
});

describe("control center HTTP API", () => {
  it("rejects missing tokens and accepts the generated project token", async () => {
    dataDir = await mkdtemp(join(tmpdir(), "ai-game-center-"));
    center = await startControlCenter({ dataDir, port: 0 });
    const origin = "http://" + center.host + ":" + center.port;

    const unauthorized = await fetch(origin + "/api/nodes");
    expect(unauthorized.status).toBe(401);

    const authorized = await fetch(origin + "/api/nodes", {
      headers: { Authorization: "Bearer " + center.token },
    });
    expect(authorized.status).toBe(200);
    expect(await authorized.json()).toEqual({ nodes: [] });
  });

  it("refuses non-loopback HTTP listeners without TLS", async () => {
    dataDir = await mkdtemp(join(tmpdir(), "ai-game-center-"));
    await expect(startControlCenter({ dataDir, host: "0.0.0.0", port: 0 })).rejects.toThrow("TLS");
  });
});
