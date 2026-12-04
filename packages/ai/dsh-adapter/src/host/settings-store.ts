import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { z } from "zod";

export const pluginSettingsSchema = z
  .object({
    instancesDir: z.string().min(1).max(260),
    defaultCore: z.string().min(1).max(32).default("paper"),
    defaultMinecraftVersion: z.string().min(1).max(32).default("1.21.4"),
    defaultPort: z.number().int().min(1024).max(65535).default(25565),
    defaultMinRamMb: z.number().int().min(512).max(131072).default(1024),
    defaultMaxRamMb: z.number().int().min(1024).max(131072).default(4096),
    requireApproval: z.boolean().default(true),
    autoCheckUpdate: z.boolean().default(true),
  })
  .refine((v) => v.defaultMinRamMb <= v.defaultMaxRamMb, { message: "默认最小内存不能高于默认最大内存" });

export type PluginSettings = z.infer<typeof pluginSettingsSchema>;

export function loadPluginSettings(settingsFile: string, fallbackInstancesDir: string): PluginSettings {
  const defaults: PluginSettings = {
    instancesDir: fallbackInstancesDir,
    defaultCore: "paper",
    defaultMinecraftVersion: "1.21.4",
    defaultPort: 25565,
    defaultMinRamMb: 1024,
    defaultMaxRamMb: 4096,
    requireApproval: true,
    autoCheckUpdate: true,
  };
  try {
    const raw = readFileSync(settingsFile, "utf8");
    const parsed = pluginSettingsSchema.safeParse({ ...defaults, ...(JSON.parse(raw) as Record<string, unknown>) });
    if (parsed.success) return parsed.data;
  } catch {
    // First run or unreadable settings file; use defaults.
  }
  return defaults;
}

export function savePluginSettings(settingsFile: string, next: PluginSettings): void {
  mkdirSync(dirname(settingsFile), { recursive: true });
  writeFileSync(settingsFile, JSON.stringify(next, null, 2) + "\n", "utf8");
}
