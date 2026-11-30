import { z } from "zod";
import { useCallback } from "react";
import { useNavigate, useSearch } from "@tanstack/react-router";
import type { SetStateAction } from "react";
import teamMembers from "./team.json";
export const citySearchSchema = z.object({
  mode: z.enum(["city", "galaxy", "split"]).catch("city"),
  height: z.enum(["linesChanged", "complexity"]).catch("linesChanged"),
  color: z.enum(["testCoverage", "bugDensity"]).catch("testCoverage"),
  range: z.coerce.number().int().min(4).max(12).catch(12),
  week: z.coerce.number().int().min(0).max(11).catch(11),
  speed: z.coerce
    .number()
    .refine((v) => [0.5, 1, 2].includes(v))
    .catch(1),
  low: z.boolean().catch(false),
  kid: z.boolean().catch(true),
  member: z
    .string()
    .max(100)
    .refine((login) => !login || teamMembers.some((person) => person.login === login))
    .catch(""),
  module: z.string().max(200).catch(""),
});
export type CitySearch = z.infer<typeof citySearchSchema>;
export function useSavedViews() {
  const view = useSearch({ from: "/analytics/code-city" });
  const navigate = useNavigate({ from: "/analytics/code-city" });
  const patch = useCallback(
    (update: Partial<CitySearch> | ((previous: CitySearch) => Partial<CitySearch>)) => {
      void navigate({
        search: (previous) => ({
          ...previous,
          ...(typeof update === "function" ? update(previous) : update),
        }),
        replace: true,
        resetScroll: false,
      });
    },
    [navigate],
  );
  const setWeek = useCallback(
    (action: SetStateAction<number>) =>
      patch((previous) => ({
        week: typeof action === "function" ? action(previous.week) : action,
      })),
    [patch],
  );
  return { view, patch, setWeek };
}
