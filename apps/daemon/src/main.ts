import { fileURLToPath } from "node:url";
import { startDaemon } from "@ai-game-server/daemon-runtime";

const dataDir = fileURLToPath(new URL("../../../data/", import.meta.url));
const runtime = await startDaemon({
  dataDir,
  instancesDir: fileURLToPath(new URL("../../../data/instances/", import.meta.url)),
  controlUrl: process.env.CONTROL_URL ?? "ws://127.0.0.1:4310/daemon",
  ...(process.env.GAME_CONTROL_TOKEN ? { token: process.env.GAME_CONTROL_TOKEN } : {}),
});

console.log("本机 Daemon 已启动，正在连接控制中心。");
const shutdown = async () => {
  await runtime.close();
  process.exit(0);
};
process.once("SIGINT", () => { void shutdown(); });
process.once("SIGTERM", () => { void shutdown(); });
