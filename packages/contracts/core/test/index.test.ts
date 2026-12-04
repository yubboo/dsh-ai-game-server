import { describe, expect, it } from "vitest";
import { parseToolInput, toolNeedsApproval } from "../src/index.js";

describe("game tool contracts", () => {
  it("requires an explicit EULA acceptance and valid RAM range", () => {
    const valid = {
      instanceId: "friends-survival",
      minecraftVersion: "26.3",
      port: 25565,
      minRamMb: 2048,
      maxRamMb: 4096,
      eulaAccepted: true,
    };
    expect(parseToolInput("paper.instance.create", valid)).toEqual(valid);
    expect(() => parseToolInput("paper.instance.create", { ...valid, eulaAccepted: false })).toThrow();
    expect(() => parseToolInput("paper.instance.create", { ...valid, minRamMb: 8192 })).toThrow();
  });

  it("requires approval for changes but not checks", () => {
    expect(toolNeedsApproval("paper.environment.check")).toBe(false);
    expect(toolNeedsApproval("paper.instance.create")).toBe(true);
    expect(toolNeedsApproval("paper.instance.start")).toBe(true);
  });

  it("rejects path-like instance IDs", () => {
    expect(() => parseToolInput("paper.instance.health", { instanceId: "../data" })).toThrow();
  });
});
