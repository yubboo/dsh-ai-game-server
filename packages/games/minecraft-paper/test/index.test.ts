import { describe, expect, it } from "vitest";
import { isSafeInstanceId, PaperAdapter, parseJavaMajor } from "../src/index.js";

describe("Paper adapter", () => {
  it("parses current and legacy Java version strings", () => {
    expect(parseJavaMajor('openjdk version "25.0.1" 2026-10-20')).toBe(25);
    expect(parseJavaMajor('java version "1.8.0_432"')).toBe(8);
    expect(parseJavaMajor("not a java version")).toBeNull();
  });

  it("rejects unsafe instance directory names", () => {
    expect(isSafeInstanceId("friends_1")).toBe(true);
    expect(isSafeInstanceId("../outside")).toBe(false);
  });

  it("uses PaperMC Fill v3 and selects a stable build", async () => {
    const calls: string[] = [];
    const fakeFetch = async (input: string | URL) => {
      const url = String(input);
      calls.push(url);
      if (url.endsWith("/versions/26.3")) {
        return Response.json({ version: { id: "26.3", java: { version: { minimum: 25 } }, support: { status: "SUPPORTED" } } });
      }
      if (url.endsWith("/versions/26.3/builds")) {
        return Response.json([
          { id: 12, channel: "ALPHA" },
          { id: 10, channel: "STABLE", downloads: { "server:default": { name: "paper.jar", url: "https://fill-data.papermc.io/file.jar", checksums: { sha256: "a".repeat(64) } } } },
        ]);
      }
      throw new Error("Unexpected URL: " + url);
    };
    const adapter = new PaperAdapter("unused", { fetcher: fakeFetch as typeof fetch });
    const release = await adapter.getRelease("26.3");
    expect(release.build).toBe(10);
    expect(release.minimumJava).toBe(25);
    expect(calls[0]).toContain("fill.papermc.io/v3/projects/paper");
  });
});
