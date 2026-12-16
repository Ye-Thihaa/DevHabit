import { createFileRoute } from "@tanstack/react-router";
import { getTeam } from "@/lib/team.server";

export const Route = createFileRoute("/api/team")({
  server: {
    handlers: {
      GET: async () =>
        Response.json(await getTeam(), {
          headers: {
            "Cache-Control": "public, max-age=60, s-maxage=600",
            "X-Content-Type-Options": "nosniff",
          },
        }),
    },
  },
});
