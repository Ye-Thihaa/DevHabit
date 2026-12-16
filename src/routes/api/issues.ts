import { createFileRoute } from "@tanstack/react-router";
import { createIssue, demoIssuesEnabled } from "@/lib/issues.server";
export const Route = createFileRoute("/api/issues")({
  server: {
    handlers: {
      GET: () =>
        Response.json({ demo: demoIssuesEnabled() }, { headers: { "Cache-Control": "no-store" } }),
      POST: ({ request }) => createIssue(request),
    },
  },
});
