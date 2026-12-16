import type { FunctionReturnType } from "convex/server";
import type { api } from "@convex/_generated/api";

export type TeamUpdates = FunctionReturnType<typeof api.checkIns.getTeamUpdates>;
export type TeamCheckIn = TeamUpdates["entries"][number];
export const CHECK_IN_MAX_LENGTH = 280;
export const CHECK_IN_STALE_MS = 7 * 24 * 60 * 60 * 1000;

export function isCheckInOutdated(entry: Pick<TeamCheckIn, "updatedAt">, now: number): boolean {
  return entry.updatedAt <= now - CHECK_IN_STALE_MS;
}

// Latest shared updates only: never infer a blocker from commits or a missing check-in.
export function summarizeCheckIns(updates: TeamUpdates, now: number) {
  const recent = updates.entries.filter((entry) => !isCheckInOutdated(entry, now));
  const blockers = recent.filter((entry) => entry.blockedBy.trim().length > 0).length;
  const helpRequests = recent.filter((entry) => entry.needHelp.trim().length > 0).length;
  const outdated = updates.entries.length - recent.length;
  const requests = recent.filter((entry) => entry.blockedBy.trim() || entry.needHelp.trim()).length;
  const status = recent.length
    ? `${recent.length} of ${updates.memberCount} teammates shared a current check-in. ${blockers} reported ${blockers === 1 ? "a blocker" : "blockers"}; ${helpRequests} asked for help.`
    : "No current check-ins have been shared. This does not mean nobody needs help.";
  return {
    blockers,
    helpRequests,
    outdated,
    requests,
    text: `${status}${outdated ? ` ${outdated} outdated ${outdated === 1 ? "update is" : "updates are"} excluded from these counts.` : ""}`,
    next:
      requests > 0
        ? "Review the shared updates and agree on who can help with the reported blockers or help requests."
        : recent.length === 0
          ? "Share a short check-in and invite teammates to add theirs."
          : null,
  };
}
