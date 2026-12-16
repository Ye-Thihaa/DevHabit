import { createFileRoute } from "@tanstack/react-router";
import { Poster } from "../../poster/Poster";
import { posterCopy } from "../../poster/copy";

export const Route = createFileRoute("/poster")({
  validateSearch: (search: Record<string, unknown>): { variant?: "background" | "plain" } => ({
    ...(search.variant === "plain" || search.variant === "background"
      ? { variant: search.variant }
      : {}),
  }),
  head: () => ({
    meta: [
      { title: `${posterCopy.projectName} — print poster` },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: PosterPage,
});

function PosterPage() {
  const { variant } = Route.useSearch();
  return <Poster variant={variant ?? "background"} />;
}
