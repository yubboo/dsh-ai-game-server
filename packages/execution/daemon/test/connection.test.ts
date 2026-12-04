import { describe, expect, it } from "vitest";
import { isSafeInstanceId } from "@ai-game-server/minecraft-paper";
import { parseToolInput } from "@ai-game-server/contracts-core";

describe("daemon tool boundary", () => {
  it("validates typed inputs again at the execution node", () => {
    expect(() => parseToolInput("paper.instance.create", {
      instanceId: "../escape",
      minecraftVersion: "26.3",
      port: 25565,
      minRamMb: 2048,
      maxRamMb: 4096,
      eulaAccepted: true,
    })).toThrow();
  });

  it("does not permit path components as instance IDs", () => {
    expect(isSafeInstanceId("world-1")).toBe(true);
    expect(isSafeInstanceId("C:\\temp")).toBe(false);
  });
});
