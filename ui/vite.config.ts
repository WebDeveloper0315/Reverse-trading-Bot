import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Backend (Fastify) listens on 4317 by default. In dev, Vite serves the UI on
// 5173 and proxies API + WebSocket traffic to the backend.
const BACKEND = "http://127.0.0.1:4317";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": { target: BACKEND, changeOrigin: true },
      "/ws": { target: BACKEND, ws: true, changeOrigin: true },
    },
  },
  build: {
    outDir: "dist",
  },
});
