import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Export the SAME /poster component without the app's auth, Google Fonts links,
// Convex connection, or dashboard dependencies. The regular route is unchanged.
export default defineConfig({
  plugins: [
    react(),
    {
      name: "poster-only-entry",
      configureServer(server) {
        server.middlewares.use((request, _response, next) => {
          if (request.url?.split("?")[0] === "/poster") request.url = "/poster/index.html";
          next();
        });
      },
    },
  ],
  server: { host: "127.0.0.1", port: 8190, strictPort: true },
  cacheDir: "node_modules/.vite-poster-preview",
});
