import { Line, LineChart, ResponsiveContainer, XAxis, YAxis, Tooltip } from "recharts";
import { Award, ExternalLink } from "lucide-react";
import { earnedBadges } from "./seededMetrics";
import type { MemberActivity } from "./teamTypes";
import { Button } from "@/components/ui/button";

export function MemberPanel({
  member,
  kidLabels,
  startIndex,
  endIndex,
}: {
  member: MemberActivity | null;
  kidLabels: boolean;
  startIndex: number;
  endIndex: number;
}) {
  if (!member)
    return (
      <aside className="rounded-xl border border-dashed border-border p-5 text-muted-foreground">
        Choose a builder to see their story and the parts they helped create.
      </aside>
    );
  const weeks = member.weeks.slice(startIndex, endIndex + 1);
  const modules = new Set(weeks.flatMap((week) => week.modulesTouched));
  const badges = earnedBadges(weeks);
  return (
    <aside
      className="min-w-0 space-y-5 rounded-xl border border-border bg-card p-5"
      aria-label={`${member.displayName} activity`}
    >
      <div>
        <h2 className="break-words text-2xl font-semibold">{member.displayName}</h2>
        {!member.isDemo && (
          <Button asChild variant="outline" size="sm" className="my-3 h-10">
            <a href={member.profileUrl} target="_blank" rel="noreferrer">
              GitHub profile <ExternalLink size={14} />
            </a>
          </Button>
        )}
        {member.isDemo && (
          <p className="my-3 text-xs font-medium text-muted-foreground">
            Fictional demo character · DevHabit showcase
          </p>
        )}
        <p className="text-sm leading-relaxed">
          In this demo, {member.displayName} worked on {modules.size} parts of the project over{" "}
          {weeks.length} weeks.
        </p>
      </div>
      <p className="rounded-md bg-amber-400/10 p-3 text-sm text-amber-700 dark:text-amber-200">
        Demo data · Activity, connections, and badges are simulated.{" "}
        {member.isDemo ? "This character is fictional." : "This GitHub identity is real."}
      </p>
      <div
        className="h-40"
        role="img"
        aria-label={`Weekly ${kidLabels ? "saves" : "commits"}; exact values in the table below`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={weeks}>
            <XAxis dataKey="weekStart" tick={{ fontSize: 10 }} minTickGap={30} />
            <YAxis width={28} tick={{ fontSize: 10 }} />
            <Tooltip
              contentStyle={{ background: "#111827", color: "#fff", border: "1px solid #475569" }}
            />
            <Line
              type="monotone"
              dataKey="commits"
              name={kidLabels ? "Saves" : "Commits"}
              stroke={member.color}
              strokeWidth={2}
              dot={false}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div className="flex flex-wrap gap-2">
        {badges.map((badge) => (
          <span
            key={badge}
            className="inline-flex items-center gap-2 rounded-md border border-border px-2 py-1 text-xs"
          >
            <Award size={14} />
            {badge}
          </span>
        ))}
      </div>
      <details open>
        <summary className="min-h-11 cursor-pointer text-sm font-semibold">
          Exact weekly numbers · Demo data
        </summary>
        <div className="max-h-72 overflow-auto">
          <table className="w-full text-left text-xs tabular-nums">
            <caption className="sr-only">
              Simulated weekly activity for {member.displayName}
            </caption>
            <thead>
              <tr>
                {[
                  "Week",
                  kidLabels ? "Saves" : "Commits",
                  kidLabels ? "Ideas sent" : "PRs opened",
                  kidLabels ? "Buddy checks" : "PRs reviewed",
                  "Review hours",
                  "Lines changed",
                  "Streak days",
                  "Project parts",
                ].map((label) => (
                  <th
                    key={label}
                    scope="col"
                    className="whitespace-nowrap border-b border-border p-2"
                  >
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {weeks.map((week) => (
                <tr key={week.weekStart}>
                  {[
                    week.weekStart,
                    week.commits,
                    week.prsOpened,
                    week.prsReviewed,
                    week.avgReviewHours,
                    week.linesChanged,
                    week.streakDays,
                    week.modulesTouched.length,
                  ].map((value, i) => (
                    <td key={i} className="whitespace-nowrap border-b border-border p-2">
                      {value}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      <p className="text-xs text-muted-foreground">
        Review Hero: 12 buddy checks. Streak Master: seven active days in a week. Project Explorer:
        four different project parts.
      </p>
    </aside>
  );
}
