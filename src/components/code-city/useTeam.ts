import { useEffect, useMemo, useState } from "react";
import localTeam from "./team.json";
import { seededActivity } from "./seededMetrics";
import { demoCrew } from "./demoCrew";
import type { TeamDataProvider, TeamResponse } from "./teamTypes";

export const demoTeamProvider: TeamDataProvider = {
  loadMembers: async (signal) => {
    const response = await fetch("/api/team", { signal });
    if (!response.ok) throw new Error("Team unavailable");
    return response.json() as Promise<TeamResponse>;
  },
  activityFor: seededActivity,
};
export function useTeam(
  weeks: string[],
  moduleIds: string[],
  provider = demoTeamProvider,
  includeDemoCrew = true,
) {
  const [team, setTeam] = useState<TeamResponse>({ members: [], source: "local", notice: null });
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const controller = new AbortController();
    provider
      .loadMembers(controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) setTeam(value);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setTeam({
            members: localTeam,
            source: "local",
            notice: "The team service is unavailable. Showing the editable local team.",
          });
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [provider]);
  const members = useMemo(
    () =>
      [...team.members, ...(includeDemoCrew ? demoCrew : [])].map((member) =>
        provider.activityFor(member, weeks, moduleIds),
      ),
    [team.members, weeks, moduleIds, provider, includeDemoCrew],
  );
  return { ...team, members, loading };
}
