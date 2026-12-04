import { z } from "zod";

const instanceId = z.string().min(1).max(48).regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/);
const minecraftVersion = z.string().min(1).max(32).regex(/^[0-9A-Za-z][0-9A-Za-z.-]*$/);

export const ToolInputSchemas = {
  "paper.versions.list": z.object({}),
  "paper.instances.list": z.object({}),
  "paper.environment.check": z.object({ minecraftVersion }),
  "paper.instance.create": z.object({
    instanceId,
    minecraftVersion,
    port: z.number().int().min(1024).max(65535),
    minRamMb: z.number().int().min(512).max(131072),
    maxRamMb: z.number().int().min(1024).max(131072),
    eulaAccepted: z.literal(true),
  }).refine((value) => value.minRamMb <= value.maxRamMb, {
    message: "最小内存不能高于最大内存",
    path: ["minRamMb"],
  }),
  "paper.instance.start": z.object({ instanceId }),
  "paper.instance.health": z.object({ instanceId }),
  "paper.instance.stop": z.object({ instanceId }),
} as const;

export const ToolNameSchema = z.enum([
  "paper.versions.list",
  "paper.instances.list",
  "paper.environment.check",
  "paper.instance.create",
  "paper.instance.start",
  "paper.instance.health",
  "paper.instance.stop",
]);

export type ToolName = z.infer<typeof ToolNameSchema>;
export type ToolInput<T extends ToolName> = z.infer<(typeof ToolInputSchemas)[T]>;
export type ToolInvocation = {
  [T in ToolName]: { toolName: T; input: ToolInput<T> }
}[ToolName];

export function parseToolInput<T extends ToolName>(toolName: T, input: unknown): ToolInput<T> {
  return ToolInputSchemas[toolName].parse(input) as ToolInput<T>;
}

export function toolNeedsApproval(toolName: ToolName): boolean {
  return toolName === "paper.instance.create" ||
    toolName === "paper.instance.start" ||
    toolName === "paper.instance.stop";
}

export type TaskStatus = "pending-approval" | "queued" | "running" | "succeeded" | "failed" | "rejected";

export interface ControlTask {
  id: string;
  nodeId: string;
  toolName: ToolName;
  input: unknown;
  source: "manual" | "dsh";
  status: TaskStatus;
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
}

export interface AuditEvent {
  id: string;
  at: string;
  kind: string;
  message: string;
  taskId?: string;
  nodeId?: string;
}

export interface ToolResponse {
  task: ControlTask;
  approvalRequired: boolean;
}
