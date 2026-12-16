import { useQuery } from "convex/react";
import { Sparkles } from "lucide-react";
import { api } from "@convex/_generated/api";
import { daysAgoStr } from "@/lib/dates";
import type { DataQuality, DatasetRow } from "@/lib/analytics-types";
import type { FieldKey } from "@/lib/fields";
import { aggregateMetric, metricTrend } from "@/lib/analytics-summary";
import { Card } from "./card";
import { TrendsCard } from "./trends-card";
import { DataQualityCard } from "./data-quality-card";
import { FieldCompletenessCards } from "./field-completeness-cards";
import { DescriptiveCard } from "./descriptive-card";
import { CorrelationsCard } from "./correlations-card";
import { LagCard } from "./lag-card";
import { PredictionCard } from "./prediction-card";
import { Skeleton } from "@/components/ui/skeleton";

const METRICS: { key: FieldKey; label: string; mode: "sum" | "max"; unit?: string }[] = [
  { key: "commits", label: "Commits", mode: "sum" },
  { key: "pullRequestsOpened", label: "PRs opened", mode: "sum" },
  { key: "reviews", label: "PR reviews", mode: "sum" },
  { key: "longestSessionMinutes", label: "Longest session", mode: "max", unit: "min" },
];

export function AnalyticsView({ range }: { range: number }) {
  const rows: DatasetRow[] | undefined = useQuery(api.analytics.getDataset, {
    startDate: daysAgoStr(range * 2 - 1),
    endDate: daysAgoStr(0),
  });
  const startDate = daysAgoStr(range - 1);
  const quality: DataQuality | null | undefined = useQuery(api.analytics.getDataQuality, {
    startDate,
    endDate: daysAgoStr(0),
  });
  const current = rows?.filter((row) => row.date >= startDate) ?? [];
  const previous = rows?.filter((row) => row.date < startDate) ?? [];
  const seeded = current.filter((row) => row.isSeeded).length;
  const busiest = [...current]
    .filter((row) => typeof row.commits === "number")
    .sort((a, b) => (b.commits ?? 0) - (a.commits ?? 0))[0];
  return (
    <div className="space-y-6">
      {seeded > 0 && (
        <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
          <span className="rounded-md bg-primary/15 px-3 py-1 font-medium text-foreground">
            Demo data
          </span>
          <span>{seeded} generated days in this range.</span>
        </div>
      )}
      <div className="analytics-kpis">
        {METRICS.map((metric) => {
          const value = aggregateMetric(current, metric.key, metric.mode);
          return (
            <section key={metric.key} className="analytics-kpi" aria-label={metric.label}>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-medium text-muted-foreground">{metric.label}</h2>
                <span className="text-sm text-muted-foreground">
                  {range === 365 ? "1y" : `${range}d`}
                </span>
              </div>
              {rows === undefined ? (
                <Skeleton className="my-3 h-9 w-24" />
              ) : (
                <p className="stat-num my-2 text-3xl font-semibold">
                  {value === null
                    ? "—"
                    : value.toLocaleString(undefined, { maximumFractionDigits: 1 })}
                  <span className="ml-1 text-base font-normal text-muted-foreground">
                    {value === null ? "" : metric.unit}
                  </span>
                </p>
              )}
              <p className="text-sm text-muted-foreground">
                {rows === undefined
                  ? "Loading comparison…"
                  : metricTrend(value, aggregateMetric(previous, metric.key, metric.mode))}
              </p>
            </section>
          );
        })}
      </div>
      <div className="analytics-chart-grid">
        <TrendsCard range={range} />
        <Card title="Highlights" description={`Your selected ${range}-day window.`} icon={Sparkles}>
          {rows === undefined ? (
            <Skeleton className="h-40 w-full" />
          ) : current.length === 0 ? (
            <p className="text-muted-foreground">
              No activity yet. Sync a repository or add a daily log.
            </p>
          ) : (
            <dl className="space-y-5">
              <div>
                <dt className="text-sm text-muted-foreground">Days with records</dt>
                <dd className="stat-num mt-1 text-xl">
                  {current.length} / {range}
                </dd>
              </div>
              <div>
                <dt className="text-sm text-muted-foreground">Busiest recorded commit day</dt>
                <dd className="mt-1">
                  {busiest ? (
                    <>
                      <span className="stat-num">{busiest.date}</span>
                      <span className="block text-sm text-muted-foreground">
                        {busiest.commits} commits
                      </span>
                    </>
                  ) : (
                    "No commit data"
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-sm text-muted-foreground">Reading these numbers</dt>
                <dd className="mt-1 text-sm text-muted-foreground">
                  Totals use recorded values; missing days are not zero. Session length is the
                  maximum. Arrows show changes, not a rating.
                  {` The previous period has ${previous.length} of ${range} days with records.`}
                </dd>
              </div>
            </dl>
          )}
        </Card>
      </div>
      <FieldCompletenessCards quality={quality} rows={current} />
      <DataQualityCard range={range} />
      <details className="rounded-xl bg-muted/20 p-4">
        <summary className="min-h-11 cursor-pointer py-3 font-medium">
          Deeper analysis & exact statistics
        </summary>
        <p className="mb-4 text-sm text-muted-foreground">
          Averages follow the selected range. Correlations, timing and what-if estimates use the
          full available history.
        </p>
        <div className="analytics-secondary-grid">
          <DescriptiveCard range={range} />
          <CorrelationsCard />
          <LagCard />
          <PredictionCard />
        </div>
      </details>
    </div>
  );
}
