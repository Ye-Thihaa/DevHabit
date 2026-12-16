import type { FunctionReturnType } from "convex/server";
import type { api } from "@convex/_generated/api";

export type WeeklyActivity = FunctionReturnType<typeof api.home.getWeeklyActivity>;
export type ActivityMetric = "commits" | "pullRequestsOpened" | "reviews";
export const HOME_METRICS: { key: ActivityMetric; label: string; explanation: string }[] = [
  { key: "commits", label: "Commits", explanation: "Saved code changes recorded by GitHub." },
  {
    key: "pullRequestsOpened",
    label: "Pull requests opened",
    explanation: "New requests to review changes; these are not merged changes or a waiting queue.",
  },
  { key: "reviews", label: "Reviews", explanation: "Recorded reviews of pull requests." },
];

export function weeklyTotal(week: WeeklyActivity["current"], key: ActivityMetric): number | null {
  const values = week.days.flatMap((day) => {
    const value = day[key];
    return typeof value === "number" && Number.isFinite(value) ? [value] : [];
  });
  return values.length ? values.reduce((sum, value) => sum + value, 0) : null;
}

export function canCompareWeeks(activity: WeeklyActivity): boolean {
  const expected = activity.memberCount * 7;
  return (
    expected > 0 &&
    [activity.current, activity.previous].every(
      (week) => week.observedRecords === expected && week.seededRecords === 0,
    )
  );
}

export function weeklyChange(activity: WeeklyActivity, key: ActivityMetric): string {
  if (!canCompareWeeks(activity)) return "Comparison needs two complete weeks of recorded data.";
  const current = weeklyTotal(activity.current, key);
  const previous = weeklyTotal(activity.previous, key);
  if (current === null || previous === null) return "No comparison available.";
  const change = current - previous;
  return change === 0
    ? "Same count as the previous 7 days."
    : `${Math.abs(change).toLocaleString()} ${change > 0 ? "more" : "fewer"} than the previous 7 days.`;
}

export function buildWeeklyBrief(activity: WeeklyActivity) {
  const { current, previous, memberCount } = activity;
  const commits = weeklyTotal(current, "commits");
  const prs = weeklyTotal(current, "pullRequestsOpened");
  const reviews = weeklyTotal(current, "reviews");
  const expected = memberCount * 7;
  const missing = Math.max(0, expected - current.observedRecords);
  const seeded = current.seededRecords + previous.seededRecords;
  const happened =
    commits === null
      ? "No synced GitHub records are available for this week yet. That does not mean no work happened."
      : `The available records contain ${commits.toLocaleString()} commits, ${(prs ?? 0).toLocaleString()} pull requests opened and ${(reviews ?? 0).toLocaleString()} reviews.${missing ? " This is a partial view of the week." : ""}${current.seededRecords ? " These totals include generated demo records." : ""}`;

  if (seeded > 0)
    return {
      happened,
      attention:
        "Generated demo records are included in this week or the comparison week. They are not evidence of real team activity.",
      next: "Sync GitHub to bring in recorded activity before using these numbers to plan work.",
      action: "sync" as const,
    };
  if (missing > 0)
    return {
      happened,
      attention: `${current.observedRecords} of ${expected} possible ${activity.scope === "team" ? "member-days" : "days"} have GitHub records. Missing records are unknown, not zero activity.${current.migratedRecords ? " Older self-reported counts are excluded." : ""}`,
      next:
        activity.scope === "team"
          ? "Ask team members with missing records to sync GitHub, then revisit the brief."
          : "Sync your GitHub activity, then revisit the brief.",
      action: "sync" as const,
    };
  return {
    happened,
    attention:
      "Activity counts cannot tell us whether a pull request is blocked, work is finished, or someone needs help.",
    next: "Use these totals to start a conversation: what shipped, what is waiting, and where can the team help?",
    action: "source" as const,
  };
}

export function formatWeekDate(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}
