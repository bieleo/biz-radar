import { fileURLToPath } from "node:url";
import { cloudflare } from "@cloudflare/vite-plugin";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Never build or publish the personal mode. It has no multi-user authentication.
export default defineConfig(({ command, mode }) => {
  if (command !== "serve" || mode !== "biz-local") throw new Error("Personal local development only");
  return {
    server: { host: "127.0.0.1", port: 5173, strictPort: true, cors: false },
    resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
    plugins: [
      { name: "local-document-stub", resolveId(id) { if (id === "base44:document") return "\0local-document"; },
        load(id) { if (id === "\0local-document") return "export function Base44Scripts(){ return null; }"; } },
      cloudflare({ configPath: "wrangler.local.jsonc", viteEnvironment: { name: "ssr" }, inspectorPort: false }),
      tanstackStart({ srcDirectory: "src" }), react(),
    ],
  };
});
