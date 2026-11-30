import { describe, expect, it } from "vitest";
import { earnedBadges, seededActivity } from "./seededMetrics";
import type { TeamMember } from "./teamTypes";
import { demoCrew } from "./demoCrew";
import { generateMockCodeCityData } from "./mockData";

const member: TeamMember = {
  login: "real-member",
  displayName: "A real member",
  avatarUrl: "",
  profileUrl: "https://github.com/real-member",
  contributions: 1,
};
describe("team demonstration metrics", () => {
  it("keeps exhibition characters distinct from real GitHub members and uses this repository", () => {
    expect(demoCrew).toHaveLength(6);
    expect(
      demoCrew.every((person) => person.isDemo && !person.profileUrl && !person.avatarUrl),
    ).toBe(true);
    expect(new Set(demoCrew.map((person) => person.login)).size).toBe(6);
    const data = generateMockCodeCityData();
    expect(data.repos.map((repo) => repo.name)).toEqual(["DevHabit"]);
    expect(data.repos[0]?.modules).toHaveLength(24);
    const modules = data.repos.flatMap((repo) => repo.modules.map((module) => module.id));
    expect(
      demoCrew
        .flatMap((person) => seededActivity(person, data.weeks, modules).weeks)
        .every((week) => week.modulesTouched.every((id) => modules.includes(id))),
    ).toBe(true);
  });
  it("is deterministic and only references supplied modules", () => {
    const weeks = ["2026-11-02", "2026-11-09"];
    const activity = seededActivity(member, weeks, ["auth", "dashboard"]);
    expect(seededActivity(member, weeks, ["auth", "dashboard"])).toEqual(activity);
    expect(activity.weeks.map((week) => week.weekStart)).toEqual(weeks);
    expect(
      activity.weeks.every((week) =>
        week.modulesTouched.every((id) => ["auth", "dashboard"].includes(id)),
      ),
    ).toBe(true);
    expect(activity.weeks.every((week) => week.streakDays >= 1 && week.streakDays <= 7)).toBe(true);
  });
  it("handles an empty city without invalid module IDs", () => {
    expect(seededActivity(member, ["2026-11-02"], []).weeks[0]?.modulesTouched).toEqual([]);
  });
  it("only earns celebrations at documented thresholds", () => {
    const week = {
      weekStart: "2026-11-02",
      commits: 4,
      prsOpened: 1,
      prsReviewed: 6,
      avgReviewHours: 2,
      linesChanged: 40,
      streakDays: 6,
      modulesTouched: ["a", "b"],
    };
    expect(earnedBadges([week])).toEqual([]);
    expect(earnedBadges([week, { ...week, streakDays: 7, modulesTouched: ["c", "d"] }])).toEqual([
      "Review Hero",
      "Streak Master",
      "Project Explorer",
    ]);
  });
});
