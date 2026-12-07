import type { spawn as nodeSpawn } from "node:child_process";
import type {
  MinecraftCoreCategory,
  MinecraftCoreInfo,
  MinecraftInstanceSummary,
} from "@dsh-ai-game-server/contracts-core";

export type Fetcher = (input: string | URL, init?: RequestInit) => Promise<Response>;
export type SpawnProcess = typeof nodeSpawn;

export interface MinecraftCoreRelease {
  core: string;
  category: MinecraftCoreCategory;
  minecraftVersion: string;
  minimumJava: number;
  build: string | number;
  channel: string;
  fileName: string;
  url: string;
  checksum: string;
  checksumAlgorithm: "sha1" | "sha256";
  fileSize?: number;
  supportStatus?: string;
}

export interface MinecraftCoreProvider {
  readonly info: MinecraftCoreInfo;
  readonly readyLogMarker: string;
  readonly stopCommand: string;
  listVersions(): Promise<string[]>;
  getRelease(minecraftVersion: string): Promise<MinecraftCoreRelease>;
  buildLaunchArgs(instance: MinecraftInstanceSummary): string[];
}

export interface MinecraftEnvironment {
  core: string;
  minecraftVersion: string;
  javaAvailable: boolean;
  javaMajor: number | null;
  javaVersionText: string;
  requiredJava: number;
  compatible: boolean;
}

export interface MinecraftHealth {
  instanceId: string;
  core: string;
  category: MinecraftCoreCategory;
  processRunning: boolean;
  tcpReachable: boolean;
  state: "created" | "running" | "stopped" | "failed" | "unknown";
  pid?: number;
  message: string;
}

export interface MinecraftCreateInput {
  instanceId: string;
  core: string;
  minecraftVersion: string;
  port: number;
  minRamMb: number;
  maxRamMb: number;
  eulaAccepted: true;
}

export interface MinecraftLogTailResult {
  instanceId: string;
  source: "memory" | "latest.log" | "empty";
  lines: string[];
  totalMatched: number;
}

export interface MinecraftFileReadResult {
  instanceId: string;
  relativePath: string;
  content: string;
  truncated: boolean;
}

export interface MinecraftFileWriteResult {
  instanceId: string;
  relativePath: string;
  bytes: number;
  backupPath?: string;
}

export interface MinecraftCommandResult {
  instanceId: string;
  command: string;
  sentAt: string;
}
