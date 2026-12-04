import { describe, expect, it } from "vitest";
import {
  ControlToDaemonMessageSchema,
  DaemonToControlMessageSchema,
  isReadOnlyTool,
  ToolDescriptorSchema,
  toMcpToolName,
} from "../src/index.js";

describe("contracts-core", () => {
  it("validates generic tool descriptors and MCP naming", () => {
    const descriptor = ToolDescriptorSchema.parse({
      name: "minecraft.instance.create",
      mcpName: toMcpToolName("minecraft.instance.create"),
      title: "创建 Minecraft 实例",
      description: "创建指定核心的 Minecraft 实例",
      category: "minecraft",
      riskLevel: "high",
      requiresApproval: true,
      timeoutMs: 300_000,
      cancellable: true,
      auditEvent: "minecraft.instance.create",
      inputJsonSchema: { type: "object", properties: {} },
    });

    expect(descriptor.mcpName).toBe("minecraft_instance_create");
    expect(isReadOnlyTool(descriptor)).toBe(false);
    expect(isReadOnlyTool({ riskLevel: "read", requiresApproval: false })).toBe(true);
  });

  it("validates daemon-to-control register and log frames", () => {
    const register = DaemonToControlMessageSchema.parse({
      type: "register",
      nodeId: "node-1",
      name: "win-local",
      platform: "win32",
      version: "0.1.0",
      tools: [],
    });
    expect(register.type).toBe("register");

    const log = DaemonToControlMessageSchema.parse({
      type: "log",
      nodeId: "node-1",
      source: "minecraft",
      instanceId: "survival",
      level: "error",
      line: "Plugin conflict detected",
      at: new Date().toISOString(),
    });
    expect(log.type).toBe("log");
  });

  it("validates control-to-daemon execute and cancel frames", () => {
    const exec = ControlToDaemonMessageSchema.parse({
      type: "execute",
      taskId: "task-1",
      toolName: "minecraft.cores.list",
      input: {},
      timeoutMs: 30_000,
    });
    expect(exec.type).toBe("execute");

    const cancel = ControlToDaemonMessageSchema.parse({
      type: "cancel",
      taskId: "task-1",
      reason: "user requested",
    });
    expect(cancel.type).toBe("cancel");
  });
});
