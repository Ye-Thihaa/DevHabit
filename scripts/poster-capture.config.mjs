import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: [
      {
        find: "convex/react",
        replacement: fileURLToPath(new URL("../poster/capture/fixtures.ts", import.meta.url)),
      },
      { find: "@convex", replacement: fileURLToPath(new URL("../convex", import.meta.url)) },
      { find: "@", replacement: fileURLToPath(new URL("../src", import.meta.url)) },
    ],
  },
  server: { host: "127.0.0.1", port: 8191, strictPort: true },
  cacheDir: "node_modules/.vite-poster-capture",
});
