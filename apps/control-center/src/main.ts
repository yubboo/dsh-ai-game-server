import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { startControlCenter } from "@ai-game-server/control-api";

const dataDir = fileURLToPath(new URL("../../../data/", import.meta.url));
const host = process.env.CONTROL_HOST ?? "127.0.0.1";
const port = Number(process.env.CONTROL_PORT ?? 4310);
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
  mcpUrl: process.env.MCP_PUBLIC_URL ?? protocol + "://" + host + ":" + port + "/mcp",
  ...(process.env.DSH_PROVIDER ? { dshProvider: process.env.DSH_PROVIDER } : {}),
  ...(process.env.DSH_MODEL ? { dshModel: process.env.DSH_MODEL } : {}),
  webRoot: fileURLToPath(new URL("../public/", import.meta.url)),
});

console.log("控制中心已启动：" + protocol + "://" + host + ":" + center.port);
if (!process.env.GAME_CONTROL_TOKEN) console.log("本地访问令牌：" + center.token);
console.log("DSH 对话入口通过项目专用 DSH Home 启动。");

const shutdown = () => {
  void center.close().then(() => process.exit(0));
};
process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
