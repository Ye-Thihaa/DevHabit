import { useEffect, useState } from "react";
import { useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { TeamUpdates } from "./team-updates";
export function TeamPeopleUpdates({ teamId }: { teamId: Id<"teams"> }) {
  const updates = useQuery(api.checkIns.getTeamUpdates, { teamId });
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60000);
    return () => window.clearInterval(timer);
  }, []);
  return <TeamUpdates teamId={teamId} updates={updates} now={now} />;
}
