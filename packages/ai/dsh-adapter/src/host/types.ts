import type { IncomingMessage, ServerResponse } from "node:http";
import { z } from "zod";

export interface DshToolDefinition {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  timeoutMs?: number;
  isConcurrencySafe?: (args: unknown) => boolean;
  output: {
    schema: Record<string, unknown>;
    render: (args: unknown, value: unknown) => Array<{ type: "text"; text: string }>;
  };
  execute: (args: unknown, exec?: { signal?: AbortSignal }) => Promise<unknown>;
}

export interface DshPreToolExecution {
  readonly name: string;
  readonly arguments: unknown;
}

export type DshPreToolDecision =
  | { kind: "allow" }
  | { kind: "deny"; reason: string }
  | { kind: "ask"; reason?: string; displayReason?: { en: string; zh?: string; [k: string]: string | undefined } };

export interface DshPluginManager {
  updateBundle?: (
    name: string,
    version: string,
    options?: { spec?: string },
  ) => Promise<unknown>;
}

export interface DshAgentPresetConfig {
  id: string;
  name: string;
  description: string;
  order?: number;
  plugins: Array<{
    id: string;
    name: string;
    config?: Record<string, unknown>;
  }>;
}

export interface DshAgentPresets {
  register?: (preset: DshAgentPresetConfig) => (() => void) | Promise<(() => void) | void> | void;
}

export interface DshContext {
  tools?: {
    register: (definition: DshToolDefinition) => () => void;
  };
  webServer?: {
    register: (route: {
      kind: "exact" | "prefix";
      path: string;
      handler: (req: IncomingMessage, res: ServerResponse) => void | Promise<void>;
    }) => () => void;
  };
  pluginManager?: DshPluginManager;
  agentPresets?: DshAgentPresets;
  homePaths?: {
    home?: string;
    data?: string;
  };
  inject?: (deps: string[], callback: (scopedCtx: DshContext) => void) => void;
  effect: (callback: () => void | (() => void | Promise<void>), label?: string) => void;
  on: (event: string, listener: (...args: any[]) => any) => () => void;
}

export interface DshGameServerConfig {
  instancesDir?: string;
}

export interface RecentLogEntry {
  at: string;
  instanceId: string;
  level: string;
  line: string;
}

export const createInstanceSchema = z
  .object({
    instanceId: z.string().min(1).max(48).regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/),
    core: z.string().min(1).max(32).default("paper"),
    minecraftVersion: z.string().min(1).max(32),
    port: z.number().int().min(1024).max(65535).default(25565),
    minRamMb: z.number().int().min(512).max(131072).default(1024),
    maxRamMb: z.number().int().min(1024).max(131072).default(4096),
    eulaAccepted: z.literal(true),
  })
  .refine((v) => v.minRamMb <= v.maxRamMb, { message: "最小内存不能高于最大内存" });
