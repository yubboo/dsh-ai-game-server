import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { startControlCenter } from "@dsh-ai-game-server/control-api";

const dataDir = fileURLToPath(new URL("../../../data/", import.meta.url));
const host = process.env.CONTROL_HOST ?? "127.0.0.1";
const port = Number(process.env.CONTROL_PORT ?? 24310);
const certPath = process.env.CONTROL_TLS_CERT;
const keyPath = process.env.CONTROL_TLS_KEY;

let tls: { cert: string; key: string } | undefined;
if (certPath || keyPath) {
  if (!certPath || !keyPath) throw new Error("CONTROL_TLS_CERT 和 CONTROL_TLS_KEY 必须同时设置");
  tls = {
    cert: await readFile(resolve(certPath), "utf8"),
    key: await readFile(resolve(keyPath), "utf8"),
  };
}

const protocol = tls ? "https" : "http";
const center = await startControlCenter({
  dataDir,
  host,
  port,
  ...(process.env.GAME_CONTROL_TOKEN ? { token: process.env.GAME_CONTROL_TOKEN } : {}),
  ...(tls ? { tls } : {}),
  ...(process.env.MCP_PUBLIC_URL ? { mcpPublicUrl: process.env.MCP_PUBLIC_URL } : {}),
  webRoot: fileURLToPath(new URL("../public/", import.meta.url)),
});

console.log(`控制中心已启动：${protocol}://${host}:${center.port}`);
console.log(`MCP 端点：${protocol}://${host}:${center.port}/mcp`);
if (!process.env.GAME_CONTROL_TOKEN) {
  console.log(`本地访问令牌：${center.token}`);
}

const shutdown = () => {
  void center.close().then(() => process.exit(0));
};
process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
