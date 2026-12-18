import { useState } from "react";
import { Info } from "lucide-react";
import type { DataQuality, DatasetRow } from "@/lib/analytics-types";
import { FIELDS, type FieldKey } from "@/lib/fields";
import { aggregateMetric } from "@/lib/analytics-summary";
import { Card } from "./card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

const GROUPS: { title: string; description: string; color: string; keys: FieldKey[] }[] = [
  {
    title: "Activity",
    description: "Recorded contributions and collaboration.",
    color: "var(--color-chart-1)",
    keys: ["commits", "pullRequestsOpened", "issuesOpened", "reviews"],
  },
  {
    title: "Code volume",
    description: "Filtered changes and daily repository counts.",
    color: "var(--color-chart-2)",
    keys: ["additions", "deletions", "reposTouched"],
  },
  {
    title: "Work habits",
    description: "Time, rest and patterns in your work.",
    color: "var(--color-chart-3)",
    keys: ["nightCommits", "longestSessionMinutes", "burnoutScore", "codingHours", "sleepHours"],
  },
  {
    title: "Practice",
    description: "Problems solved, measured by LeetCode or recorded in your daily log.",
    color: "var(--color-chart-5)",
    keys: ["problemsSolved"],
  },
];
const AVERAGES: FieldKey[] = ["reposTouched", "burnoutScore", "sleepHours"];

function observedValue(rows: DatasetRow[], key: FieldKey): string {
  const value = aggregateMetric(rows, key, key === "longestSessionMinutes" ? "max" : "sum");
  if (value === null) return "No recorded value";
  const count = rows.filter(
    (row) => typeof row[key] === "number" && Number.isFinite(row[key]),
  ).length;
  const average = AVERAGES.includes(key);
  const number = average ? value / count : value;
  const unit = FIELDS.find((field) => field.key === key)?.unit;
  return `${number.toLocaleString(undefined, { maximumFractionDigits: 1 })}${unit ? ` ${unit}` : ""} ${average ? "avg/day" : key === "longestSessionMinutes" ? "max" : "total"}`;
}

function CoverageHint({ label, explanation }: { label: string; explanation: string }) {
  // Scrolling the trigger into view dismisses a hover tooltip. Keep
  // keyboard focus independent so the explanation stays readable.
  const [focused, setFocused] = useState(false);
  const [hovered, setHovered] = useState(false);
  function dismiss() {
    setFocused(false);
    setHovered(false);
  }
  return (
    <Tooltip open={focused || hovered} onOpenChange={setHovered}>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={`Explain coverage for ${label}`}
          className="metric-info"
          onFocus={() => setFocused(true)}
          onBlur={dismiss}
          onClick={(event) => event.currentTarget.focus()}
        >
          <Info className="size-4" />
        </button>
      </TooltipTrigger>
      <TooltipContent className="max-w-xs text-sm" onEscapeKeyDown={dismiss}>
        {explanation}
      </TooltipContent>
    </Tooltip>
  );
}

export function FieldCompletenessCards({
  quality,
  rows,
}: {
  quality: DataQuality | null | undefined;
  rows: DatasetRow[];
}) {
  return (
    <section aria-labelledby="metric-coverage-title" className="space-y-4">
      <div>
        <h2 id="metric-coverage-title" className="text-lg font-semibold">
          Metrics & data coverage
        </h2>
        <p className="mt-1 text-muted-foreground">
          Bars show recorded days ÷ calendar days in the selected range. Equal percentages mean
          equal availability, not equal activity or a score. Recorded zeroes count; missing values
          do not.
        </p>
      </div>
      <ul
        aria-label="Metric group legend"
        className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground"
      >
        {GROUPS.map((group) => (
          <li key={group.title} className="flex items-center gap-2">
            <span className="size-2 rounded-full" style={{ background: group.color }} />
            {group.title}
          </li>
        ))}
      </ul>
      <TooltipProvider>
        <div className="analytics-metric-grid">
          {GROUPS.map((group) => (
            <Card key={group.title} title={group.title} description={group.description}>
              {quality === undefined ? (
                <div aria-label={`Loading ${group.title}`} className="space-y-5">
                  {group.keys.map((key) => (
                    <Skeleton key={key} className="h-12 w-full" />
                  ))}
                </div>
              ) : !quality?.totalDays ? (
                <p className="text-muted-foreground">
                  No data in this range. Sync a source or add a daily log.
                </p>
              ) : (
                <div className="divide-y divide-border/50">
                  {group.keys.map((key) => {
                    const field = quality.fieldCompleteness.find((field) => field.key === key);
                    const present = field?.present ?? 0;
                    const percent =
                      quality.calendarDays > 0
                        ? Math.min(100, Math.max(0, (present / quality.calendarDays) * 100))
                        : 0;
                    const explanation = `${present} of ${quality.calendarDays} calendar days have a recorded ${field?.label ?? key} value (${percent.toFixed(1)}%). This measures data coverage, not performance. Zero is recorded data.`;
                    return (
                      <div key={key} className="metric-coverage-row">
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            aria-hidden
                            className="size-2 shrink-0 rounded-full"
                            style={{ background: group.color }}
                          />
                          <span className="text-sm font-medium">
                            {field?.label ?? FIELDS.find((field) => field.key === key)?.label}
                          </span>
                          <CoverageHint label={field?.label ?? key} explanation={explanation} />
                        </div>
                        <span className="stat-num text-right text-sm">
                          {percent.toFixed(0)}%{" "}
                          <span className="text-muted-foreground">
                            ({present}/{quality.calendarDays} days)
                          </span>
                        </span>
                        <div
                          className="h-2 overflow-hidden rounded-full bg-muted"
                          role="meter"
                          aria-label={`${field?.label ?? key} coverage`}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuenow={percent}
                          aria-valuetext={explanation}
                        >
                          <div
                            className="h-full rounded-full"
                            style={{ width: `${percent}%`, background: group.color }}
                          />
                        </div>
                        <span className="stat-num text-right text-sm text-muted-foreground">
                          {observedValue(rows, key)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          ))}
        </div>
      </TooltipProvider>
    </section>
  );
}
