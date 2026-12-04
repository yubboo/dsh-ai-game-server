import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    host: "127.0.0.1",
    port: Number(process.env.AI_GAME_SERVER_UI_PORT ?? 5173),
    strictPort: true,
    proxy: {
      "/api": { target: `http://127.0.0.1:${process.env.CONTROL_PORT ?? 24310}` },
      "/mcp": { target: `http://127.0.0.1:${process.env.CONTROL_PORT ?? 24310}` },
    },
  },
  build: {
    outDir: "../../../apps/control-center/public",
    emptyOutDir: true,
  },
});
