import { z } from "zod";
import { ToolDescriptorSchema, ToolNameSchema } from "./tools.js";

export const DaemonRegisterMessageSchema = z.object({
  type: z.literal("register"),
  nodeId: z.string().min(1).max(128),
  name: z.string().min(1).max(100),
  platform: z.string().min(1).max(40),
  version: z.string().min(1).max(40),
  tools: z.array(ToolDescriptorSchema),
});

export const DaemonHeartbeatMessageSchema = z.object({
  type: z.literal("heartbeat"),
  nodeId: z.string().min(1).max(128),
});

export const DaemonResultMessageSchema = z.object({
  type: z.literal("result"),
  taskId: z.string().min(1).max(128),
  ok: z.boolean(),
  result: z.unknown().optional(),
  error: z.string().max(8_000).optional(),
});

export const DaemonEventMessageSchema = z.object({
  type: z.literal("event"),
  nodeId: z.string().min(1).max(128),
  kind: z.string().min(1).max(80),
  message: z.string().min(1).max(4_000),
  taskId: z.string().min(1).max(128).optional(),
});

export const DaemonLogMessageSchema = z.object({
  type: z.literal("log"),
  nodeId: z.string().min(1).max(128),
  source: z.string().min(1).max(80),
  instanceId: z.string().min(1).max(64).optional(),
  level: z.enum(["info", "warn", "error"]).default("info"),
  line: z.string().max(4_000),
  at: z.string().min(1).max(64),
});

export const DaemonToControlMessageSchema = z.discriminatedUnion("type", [
  DaemonRegisterMessageSchema,
  DaemonHeartbeatMessageSchema,
  DaemonResultMessageSchema,
  DaemonEventMessageSchema,
  DaemonLogMessageSchema,
]);
export type DaemonToControlMessage = z.infer<typeof DaemonToControlMessageSchema>;

export const ControlRegisteredMessageSchema = z.object({
  type: z.literal("registered"),
  nodeId: z.string().min(1).max(128),
});

export const ControlExecuteMessageSchema = z.object({
  type: z.literal("execute"),
  taskId: z.string().min(1).max(128),
  toolName: ToolNameSchema,
  input: z.unknown(),
  timeoutMs: z.number().int().min(1_000).max(3_600_000),
});

export const ControlCancelMessageSchema = z.object({
  type: z.literal("cancel"),
  taskId: z.string().min(1).max(128),
  reason: z.string().max(500).optional(),
});

export const ControlToDaemonMessageSchema = z.discriminatedUnion("type", [
  ControlRegisteredMessageSchema,
  ControlExecuteMessageSchema,
  ControlCancelMessageSchema,
]);
export type ControlToDaemonMessage = z.infer<typeof ControlToDaemonMessageSchema>;
