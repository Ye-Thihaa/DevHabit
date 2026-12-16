import { describe, expect, it } from "vitest";
import { aggregateMetric, metricTrend } from "./analytics-summary";
import type { DatasetRow } from "./analytics-types";
const row = (values: Partial<DatasetRow>): DatasetRow => ({
  date: "2026-12-12",
  hasSelfReported: false,
  hasGithub: true,
  hasWakatime: false,
  hasLeetcode: false,
  isSeeded: false,
  githubDetailLevel: "calendar",
  codingHoursSource: null,
  problemsSolvedSource: null,
  commitsByBucket: null,
  ...values,
});
describe("analytics headline metrics", () => {
  it("keeps missing observations distinct from recorded zero", () => {
    expect(aggregateMetric([row({ commits: null }), row({})], "commits")).toBeNull();
    expect(aggregateMetric([row({ commits: 0 }), row({})], "commits")).toBe(0);
  });
  it("sums contributions but takes the longest session", () => {
    const rows = [
      row({ commits: 3, longestSessionMinutes: 30 }),
      row({ commits: 7, longestSessionMinutes: 70 }),
    ];
    expect(aggregateMetric(rows, "commits")).toBe(10);
    expect(aggregateMetric(rows, "longestSessionMinutes", "max")).toBe(70);
  });
  it("does not produce infinite or invented comparisons", () => {
    expect(metricTrend(10, null)).toBe("No comparison data");
    expect(metricTrend(10, 0)).toBe("↑ New activity");
    expect(metricTrend(0, 0)).toBe("→ No change");
    expect(metricTrend(15, 10)).toBe("↑ 50.0% vs previous period");
  });
});
