import { z } from "zod";

export const ToolRiskLevelSchema = z.enum(["read", "low", "medium", "high"]);
export type ToolRiskLevel = z.infer<typeof ToolRiskLevelSchema>;

export const ToolNameSchema = z
  .string()
  .min(3)
  .max(64)
  .regex(/^[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)+$/, "工具名必须采用 <domain>.<resource>.<action> 格式");

export const McpToolNameSchema = z
  .string()
  .min(3)
  .max(64)
  .regex(/^[a-zA-Z0-9_-]+$/);

export function toMcpToolName(toolName: string): string {
  return toolName.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64);
}

export const ToolDescriptorSchema = z.object({
  name: ToolNameSchema,
  mcpName: McpToolNameSchema,
  title: z.string().min(1).max(80),
  description: z.string().min(1).max(500),
  category: z.string().min(1).max(40),
  riskLevel: ToolRiskLevelSchema,
  requiresApproval: z.boolean(),
  timeoutMs: z.number().int().min(1_000).max(3_600_000),
  cancellable: z.boolean(),
  auditEvent: z.string().min(1).max(80),
  inputJsonSchema: z.record(z.string(), z.unknown()),
});

export type ToolDescriptor = z.infer<typeof ToolDescriptorSchema>;

export function isReadOnlyTool(descriptor: Pick<ToolDescriptor, "riskLevel" | "requiresApproval">): boolean {
  return descriptor.riskLevel === "read" && !descriptor.requiresApproval;
}
