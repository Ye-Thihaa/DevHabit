import type { DatasetRow } from "@/lib/analytics-types";
import type { FieldKey } from "@/lib/fields";

// Missing observations stay missing. A recorded zero is a real observation.
export function aggregateMetric(
  rows: DatasetRow[],
  key: FieldKey,
  mode: "sum" | "max" = "sum",
): number | null {
  const values = rows
    .map((row) => row[key])
    .filter((value): value is number => typeof value === "number" && Number.isFinite(value));
  if (!values.length) return null;
  return mode === "max" ? Math.max(...values) : values.reduce((sum, value) => sum + value, 0);
}

export function metricTrend(current: number | null, previous: number | null): string {
  if (current === null || previous === null) return "No comparison data";
  if (previous === 0) return current === 0 ? "→ No change" : "↑ New activity";
  const change = ((current - previous) / Math.abs(previous)) * 100;
  return `${change > 0 ? "↑" : change < 0 ? "↓" : "→"} ${Math.abs(change).toFixed(1)}% vs previous period`;
}
