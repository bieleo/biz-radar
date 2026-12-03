import { fileURLToPath } from "node:url";
import { cloudflare } from "@cloudflare/vite-plugin";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";
import { puertoSearxngLocal } from "./local-searxng-config.js";
import { officeMiddleware } from "./local-office.js";
import { googleCalendarMiddleware } from "./local-calendar.js";

// Never build or publish the personal mode. It has no multi-user authentication.
export default defineConfig(({ command, mode }) => {
  if (command !== "serve" || mode !== "biz-local") throw new Error("Personal local development only");
  return {
    server: { host: "127.0.0.1", port: 5173, strictPort: true, cors: false },
    resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
    plugins: [
      { name: "bizradar-oficina-local", configureServer(server) {
        const env = loadEnv(mode, server.config.root, ["BIZRADAR_", "BIZ_RADAR_"]);
        server.middlewares.use(officeMiddleware({ root: server.config.root, searxPort: puertoSearxngLocal(server.config.root, env.BIZRADAR_SEARXNG_PORT), imageCheckpoint: env.BIZ_RADAR_IMAGE_CHECKPOINT }));
        server.middlewares.use(googleCalendarMiddleware({ env }));
      } },
      { name: "bizradar-local-health", configureServer(server) {
        server.middlewares.use((req, res, next) => {
          if (req.method !== "GET" || req.url !== "/__bizradar_health") return next();
          res.setHeader("Content-Type", "text/plain; charset=utf-8");
          res.setHeader("Cache-Control", "no-store");
          res.end("BIZRADAR_LOCAL_READY_V1");
        });
      } },
      { name: "local-document-stub", resolveId(id) { if (id === "base44:document") return "\0local-document"; },
        load(id) { if (id === "\0local-document") return "export function Base44Scripts(){ return null; }"; } },
      cloudflare({ configPath: "wrangler.local.jsonc", viteEnvironment: { name: "ssr" }, inspectorPort: false }),
      tanstackStart({ srcDirectory: "src" }), react(),
    ],
  };
});

