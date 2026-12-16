import { ChartColumn } from "lucide-react";
import { Card } from "./card";
import { formatWeekDate, type WeeklyActivity } from "@/lib/weekly-brief";

export function HomeActivityChart({ activity }: { activity: WeeklyActivity }) {
  const max = Math.max(1, ...activity.current.days.map((day) => day.commits ?? 0));
  const hasData = activity.current.observedRecords > 0;
  return (
    <Card
      title="Activity this week"
      description="Commits per day · saved code changes"
      icon={ChartColumn}
    >
      {hasData ? (
        <ul className="grid h-56 grid-cols-7 gap-2 sm:gap-4" aria-label="Daily recorded commits">
          {activity.current.days.map((day) => (
            <li key={day.date} className="flex min-w-0 flex-col items-center gap-2">
              <span className="stat-num text-sm font-semibold">{day.commits ?? "—"}</span>
              <div className="relative w-full flex-1 overflow-hidden rounded-md bg-muted/50">
                {day.commits !== null && day.commits > 0 && (
                  <div
                    className="absolute inset-x-0 bottom-0 rounded-md bg-primary/80"
                    style={{ height: `${(day.commits / max) * 100}%`, minHeight: 3 }}
                  />
                )}
              </div>
              <span className="text-center text-xs text-muted-foreground sm:text-sm">
                {formatWeekDate(day.date)}
              </span>
              <span className="sr-only">
                {day.commits === null ? "No records" : `${day.commits} recorded commits`}
                {day.observedMembers < activity.memberCount ? "; incomplete coverage" : ""}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <div className="grid h-56 place-items-center rounded-xl bg-muted/30 px-5 text-center text-muted-foreground">
          Sync GitHub to see this week’s activity here.
        </div>
      )}
      <p className="mt-4 text-sm text-muted-foreground">
        A dash means no records. Bars show available counts, including any demo records labelled
        above. Activity volume is not a quality score.
      </p>
    </Card>
  );
}
