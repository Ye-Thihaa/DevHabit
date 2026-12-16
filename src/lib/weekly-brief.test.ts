import { describe, expect, it } from "vitest";
import {
  buildWeeklyBrief,
  canCompareWeeks,
  weeklyChange,
  weeklyTotal,
  type WeeklyActivity,
} from "./weekly-brief";

function activity(): WeeklyActivity {
  const week = {
    days: Array.from({ length: 7 }, (_, i) => ({
      date: `2026-12-${String(6 + i).padStart(2, "0")}`,
      commits: 2 as number | null,
      pullRequestsOpened: 1 as number | null,
      reviews: 1 as number | null,
      observedMembers: 1,
    })),
    observedRecords: 7,
    seededRecords: 0,
    migratedRecords: 0,
    membersWithData: 1,
  };
  return {
    scope: "personal",
    name: "Your activity",
    repoFullName: null,
    startDate: "2026-12-06",
    endDate: "2026-12-12",
    memberCount: 1,
    latestFetchedAt: 1,
    current: week,
    previous: structuredClone(week),
  };
}

describe("weekly brief", () => {
  it("does not invent zero activity or completed work from absent records", () => {
    const data = activity();
    data.current.days.forEach((day) => {
      day.commits = null;
      day.pullRequestsOpened = null;
      day.reviews = null;
    });
    data.current.observedRecords = 0;
    expect(weeklyTotal(data.current, "commits")).toBeNull();
    expect(buildWeeklyBrief(data).happened).toContain("does not mean no work happened");
    expect(buildWeeklyBrief(data).action).toBe("sync");
    expect(canCompareWeeks(data)).toBe(false);
  });
  it("withholds misleading comparisons when coverage or provenance differs", () => {
    const data = activity();
    data.previous.observedRecords = 6;
    expect(canCompareWeeks(data)).toBe(false);
    expect(weeklyChange(data, "commits")).toContain("two complete weeks");
    data.previous.observedRecords = 7;
    data.previous.seededRecords = 1;
    expect(canCompareWeeks(data)).toBe(false);
    expect(buildWeeklyBrief(data).attention).toContain("comparison week");
    expect(buildWeeklyBrief(data).action).toBe("sync");
  });
  it("shows exact changes only for complete recorded weeks and never implies performance", () => {
    const data = activity();
    data.current.days[0]!.commits = 5;
    expect(weeklyChange(data, "commits")).toBe("3 more than the previous 7 days.");
    expect(buildWeeklyBrief(data).happened).toContain(
      "17 commits, 7 pull requests opened and 7 reviews",
    );
    expect(buildWeeklyBrief(data).attention).toContain("cannot tell us");
    expect(buildWeeklyBrief(data).action).toBe("source");
  });
  it("preserves explicit zero without inferring inactivity or a review backlog", () => {
    const data = activity();
    data.current.days.forEach((day) => {
      day.commits = 0;
      day.pullRequestsOpened = 0;
      day.reviews = 0;
    });
    expect(weeklyTotal(data.current, "commits")).toBe(0);
    expect(buildWeeklyBrief(data).happened).toContain("0 commits");
    expect(buildWeeklyBrief(data).next).toContain("conversation");
  });
});
