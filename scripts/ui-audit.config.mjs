import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";
const path = (value) => fileURLToPath(new URL(value, import.meta.url));
export default defineConfig({
  plugins: [
    {
      name: "audit-history",
      configureServer(server) {
        server.middlewares.use((req, _res, next) => {
          if (
            req.url?.startsWith("/ui-audit/harness/dashboard") ||
            req.url?.startsWith("/ui-audit/harness/team") ||
            req.url?.startsWith("/ui-audit/harness/settings") ||
            req.url?.startsWith("/ui-audit/harness/log")
          )
            req.url = "/ui-audit/harness/index.html";
          next();
        });
      },
    },
    react(),
    tailwindcss(),
  ],
  resolve: {
    alias: [
      { find: "convex/react", replacement: path("../ui-audit/harness/fixtures.mjs") },
      { find: "@convex-dev/auth/react", replacement: path("../ui-audit/harness/fixtures.mjs") },
      { find: "@/lib/auth-hooks", replacement: path("../ui-audit/harness/fixtures.mjs") },
      { find: "@convex", replacement: path("../convex") },
      { find: "@", replacement: path("../src") },
    ],
  },
  server: { host: "127.0.0.1", port: 8192, strictPort: true },
  cacheDir: "node_modules/.vite-ui-audit",
});
