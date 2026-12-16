import { ChartSpline } from "lucide-react";
import { useState } from "react";
import { useQuery } from "convex/react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { Skeleton } from "@/components/ui/skeleton";
import { Card } from "@/components/dashboard/card";
import type { DatasetRow, RollingRow } from "@/lib/analytics-types";
import { CheckToggle } from "@/components/ui/check-toggle";
import { FIELDS, type FieldKey } from "@/lib/fields";
import { daysAgoStr } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { api } from "@convex/_generated/api";

const COLORS = [
  "var(--color-chart-1)",
  "var(--color-chart-2)",
  "var(--color-chart-3)",
  "var(--color-chart-4)",
  "var(--color-chart-5)",
  "var(--color-chart-6)",
];

export function TrendsCard({ range }: { range: number }) {
  const [smooth, setSmooth] = useState(true);
  const [selected, setSelected] = useState<FieldKey[]>([
    "commits",
    "pullRequestsOpened",
    "reviews",
  ]);

  const startDate = daysAgoStr(range - 1);
  const endDate = daysAgoStr(0);

  const raw: DatasetRow[] | undefined = useQuery(api.analytics.getDataset, { startDate, endDate });
  const rolling: RollingRow[] | undefined = useQuery(api.analytics.getRollingAverages, {
    startDate,
    endDate,
    windowDays: 7,
  });

  const loading = raw === undefined || rolling === undefined;

  // Daily values on a 90-day window are mostly noise; the 7-day rolling mean is
  // what makes a trend legible. Both are available because the raw series is
  // what the statistics are actually computed from.
  const data = smooth
    ? (rolling ?? []).map((r) => ({ date: r.date, label: r.date.slice(5), ...r.averages }))
    : (raw ?? []).map((r) => ({ ...r, label: r.date.slice(5) }));

  const toggle = (key: FieldKey) =>
    setSelected((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));

  return (
    <Card
      title="Activity over time"
      description="Daily contributions across the selected range. Choose other fields to explore."
      icon={ChartSpline}
    >
      <div className="flex flex-wrap items-center gap-2">
        <CheckToggle checked={smooth} onCheckedChange={setSmooth}>
          7-day rolling mean
        </CheckToggle>
        <span className="font-mono text-xs text-muted-foreground">
          {loading ? "Loading…" : `${raw?.length ?? 0} days with data`}
        </span>
      </div>

      <ul aria-label="Chart legend" className="mt-4 flex flex-wrap gap-4 text-sm">
        {selected.map((key, index) => (
          <li key={key} className="flex items-center gap-2">
            <span
              className="size-2 rounded-full"
              style={{ background: COLORS[index % COLORS.length] }}
            />
            {FIELDS.find((field) => field.key === key)?.label}
          </li>
        ))}
      </ul>
      <details className="mt-3">
        <summary className="min-h-11 cursor-pointer py-3 text-sm text-muted-foreground">
          Choose chart fields ({selected.length} selected)
        </summary>
        <div className="mt-2 flex flex-wrap gap-2">
          {FIELDS.map((f) => {
            const active = selected.includes(f.key);
            return (
              <button
                key={f.key}
                type="button"
                onClick={() => toggle(f.key)}
                aria-pressed={active}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition-colors",
                  active
                    ? "border-primary/40 bg-primary/10 text-foreground"
                    : "border-border text-muted-foreground hover:text-foreground",
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    "size-1.5 rounded-full",
                    f.source !== "self" ? "bg-chart-2" : "bg-chart-5",
                  )}
                />
                {f.label}
              </button>
            );
          })}
        </div>
      </details>

      <div className="mt-4 h-72 min-w-0 w-full">
        {loading ? (
          <Skeleton className="h-full w-full" aria-label="Loading activity chart" />
        ) : selected.length === 0 ? (
          <div className="grid h-full place-items-center rounded-xl border border-dashed border-border">
            <p className="text-sm text-muted-foreground">Select at least one field to plot.</p>
          </div>
        ) : data.length === 0 ? (
          <div className="grid h-full place-items-center rounded-xl border border-dashed border-border px-6 text-center">
            <p className="text-sm text-muted-foreground">
              {loading
                ? "Loading…"
                : "No data in this range yet — back-fill from GitHub or add a daily log."}
            </p>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
              <CartesianGrid stroke="var(--color-border)" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 14, fill: "var(--color-muted-foreground)" }}
                stroke="var(--color-border)"
                minTickGap={24}
              />
              <YAxis
                tick={{ fontSize: 14, fill: "var(--color-muted-foreground)" }}
                stroke="var(--color-border)"
              />
              <Tooltip
                contentStyle={{
                  background: "var(--color-popover)",
                  border: "1px solid var(--color-border)",
                  borderRadius: 12,
                  fontSize: 14,
                  color: "var(--color-popover-foreground)",
                }}
                formatter={(value: number | string) =>
                  typeof value === "number" ? value.toFixed(2) : value
                }
              />
              {selected.map((key, i) => (
                <Line
                  key={key}
                  type="monotone"
                  dataKey={key}
                  name={FIELDS.find((f) => f.key === key)?.label ?? key}
                  stroke={COLORS[i % COLORS.length] ?? COLORS[0]}
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                  connectNulls={false}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>

      <p className="mt-3 text-xs text-muted-foreground">
        Fields retain their own units; use the legend and tooltip for exact values. Gaps are days
        with no data for that field — they are not zeros, and the statistics drop them rather than
        filling them in.
      </p>
    </Card>
  );
}
