import { fileURLToPath } from "node:url";
import { startDaemon } from "@dsh-ai-game-server/daemon-runtime";
import { minecraftPlugin } from "@dsh-ai-game-server/minecraft";

const dataDir = fileURLToPath(new URL("../../../data/", import.meta.url));
const instancesDir = fileURLToPath(new URL("../../../data/instances/", import.meta.url));

const runtime = await startDaemon({
  dataDir,
  controlUrl: process.env.CONTROL_URL ?? "ws://127.0.0.1:24310/daemon",
  ...(process.env.GAME_CONTROL_TOKEN ? { token: process.env.GAME_CONTROL_TOKEN } : {}),
  plugins: [
    (ctx) => {
      ctx.plugin(minecraftPlugin, { instancesDir });
    },
  ],
});

console.log("本机 Daemon 已启动（已挂载 Minecraft 多核心插件），正在连接控制中心。");
const shutdown = async () => {
  await runtime.close();
  process.exit(0);
};
process.once("SIGINT", () => { void shutdown(); });
process.once("SIGTERM", () => { void shutdown(); });
