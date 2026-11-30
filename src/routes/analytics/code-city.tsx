import { createFileRoute } from "@tanstack/react-router";

import { CodeCityPage } from "@/components/code-city/CodeCityPage";
import { citySearchSchema } from "@/components/code-city/savedViews";

export const Route = createFileRoute("/analytics/code-city")({
  validateSearch: (search) => {
    const parsed = citySearchSchema.parse(search);
    return { ...parsed, week: Math.min(parsed.week, parsed.range - 1) };
  },
  head: () => ({
    meta: [
      { title: "Code City — devhabit" },
      {
        name: "description",
        content: "Explore module-level engineering activity as an interactive 3D city.",
      },
    ],
  }),
  component: CodeCityPage,
});
