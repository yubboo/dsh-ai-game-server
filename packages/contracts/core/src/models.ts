import { z } from "zod";
import type { ToolDescriptor } from "./tools.js";

export const TaskStatusSchema = z.enum([
  "pending-approval",
  "queued",
  "running",
  "succeeded",
  "failed",
  "rejected",
  "cancelled",
  "timed-out",
]);
export type TaskStatus = z.infer<typeof TaskStatusSchema>;

export const TaskSourceSchema = z.enum(["manual", "mcp", "system"]);
export type TaskSource = z.infer<typeof TaskSourceSchema>;

export interface ControlTask {
  id: string;
  nodeId: string;
  toolName: string;
  input: unknown;
  source: TaskSource;
  status: TaskStatus;
  riskLevel: "read" | "low" | "medium" | "high";
  requiresApproval: boolean;
  createdAt: string;
  updatedAt: string;
  result?: unknown;
  error?: string;
}

export interface NodeRecord {
  id: string;
  name: string;
  platform: string;
  version: string;
  registeredAt: string;
  lastSeenAt: string;
  online: boolean;
  tools: ToolDescriptor[];
}

export interface AuditEvent {
  id: string;
  at: string;
  kind: string;
  message: string;
  taskId?: string;
  nodeId?: string;
  metadata?: Record<string, unknown>;
}

export interface LogEntry {
  id: string;
  at: string;
  nodeId: string;
  source: string;
  instanceId?: string;
  level: "info" | "warn" | "error";
  line: string;
}

export interface ToolExecutionResponse {
  task: ControlTask;
  approvalRequired: boolean;
}

export const MinecraftCoreCategorySchema = z.enum([
  "vanilla",
  "plugin",
  "modded",
  "hybrid",
  "proxy",
]);
export type MinecraftCoreCategory = z.infer<typeof MinecraftCoreCategorySchema>;

export interface MinecraftCoreInfo {
  id: string;
  name: string;
  category: MinecraftCoreCategory;
  description: string;
  supportsPlugins: boolean;
  supportsMods: boolean;
  isProxy: boolean;
  implemented: boolean;
}

export interface MinecraftInstanceSummary {
  instanceId: string;
  core: string;
  category: MinecraftCoreCategory;
  minecraftVersion: string;
  port: number;
  minRamMb: number;
  maxRamMb: number;
  eulaAccepted: true;
  state: "created" | "running" | "stopped" | "failed";
  createdAt: string;
  minimumJava: number;
  build: string | number;
}
