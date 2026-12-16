/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { describe, expect, test } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema.js";
import type { Id } from "./_generated/dataModel";

const modules = import.meta.glob("./**/*.{js,ts}");
const END = "2026-12-12";

async function setup() {
  const t = convexTest(schema, modules);
  const ids = await t.run(async (ctx) => ({
    pm: await ctx.db.insert("users", { name: "Manager" }),
    member: await ctx.db.insert("users", { name: "Member" }),
    outsider: await ctx.db.insert("users", { name: "Outsider" }),
  }));
  const manager = t.withIdentity({ subject: ids.pm });
  const { teamId } = await manager.mutation(api.teams.createTeam, { name: "Project team" });
  await t.run(async (ctx) => {
    await ctx.db.patch(teamId, { githubRepoFullName: "school/project" });
    await ctx.db.insert("teamMembers", {
      teamId,
      userId: ids.member,
      email: "member@example.com",
      role: "member",
      status: "active",
      invitedAt: 1,
    });
  });
  const insert = (
    userId: Id<"users">,
    values: {
      date?: string;
      commits?: number;
      isSeeded?: boolean;
      detailLevel?: "calendar" | "migrated";
    },
  ) =>
    t.run((ctx) =>
      ctx.db.insert("githubDaily", {
        userId,
        date: END,
        commits: 3,
        pullRequestsOpened: 2,
        issuesOpened: 1,
        reviews: 1,
        detailLevel: "calendar",
        fetchedAt: 100,
        ...values,
      }),
    );
  return { t, ids, manager, teamId, insert };
}

describe("Home weekly activity", () => {
  test("requires authentication and retains PM-only team access", async () => {
    const { t, ids, manager, teamId } = await setup();
    await expect(t.query(api.home.getWeeklyActivity, { endDate: END })).rejects.toThrow(
      "Not signed in",
    );
    for (const userId of [ids.member, ids.outsider]) {
      await expect(
        t
          .withIdentity({ subject: userId })
          .query(api.home.getWeeklyActivity, { endDate: END, teamId }),
      ).rejects.toThrow("Only the project manager");
    }
    expect(
      (await manager.query(api.home.getWeeklyActivity, { endDate: END, teamId })).memberCount,
    ).toBe(2);
  });

  test("sums only authorized accounts, retains missing days, and excludes private fields", async () => {
    const { t, ids, manager, teamId, insert } = await setup();
    await insert(ids.pm, { commits: 4 });
    await insert(ids.member, { commits: 6 });
    await insert(ids.outsider, { commits: 99 });
    const team = await manager.query(api.home.getWeeklyActivity, { endDate: END, teamId });
    expect(team.current.days.at(-1)).toEqual({
      date: END,
      commits: 10,
      pullRequestsOpened: 4,
      reviews: 2,
      observedMembers: 2,
    });
    expect(team.current.days[0].commits).toBeNull();
    expect(team.current.observedRecords).toBe(2);
    expect(team.repoFullName).toBe("school/project");
    expect(team).not.toHaveProperty("members");
    for (const field of ["email", "sleepHours", "burnoutScore", "wakatimeApiKey"])
      expect(JSON.stringify(team)).not.toContain(field);
    const personal = await t
      .withIdentity({ subject: ids.member })
      .query(api.home.getWeeklyActivity, { endDate: END });
    expect(personal.scope).toBe("personal");
    expect(personal.current.days.at(-1)?.commits).toBe(6);
  });

  test("separates weeks, preserves recorded zero and discloses seeded and migrated records", async () => {
    const { ids, manager, insert } = await setup();
    await insert(ids.pm, { commits: 0, isSeeded: true });
    await insert(ids.pm, { date: "2026-12-05", commits: 8 });
    await insert(ids.pm, { date: "2026-12-06", commits: 100, detailLevel: "migrated" });
    await insert(ids.pm, { date: "2026-11-28", commits: 200 });
    const result = await manager.query(api.home.getWeeklyActivity, { endDate: END });
    expect(result.current.days.at(-1)?.commits).toBe(0);
    expect(result.current.days[0]?.commits).toBeNull();
    expect(result.current.seededRecords).toBe(1);
    expect(result.current.migratedRecords).toBe(1);
    expect(result.previous.days.at(-1)?.commits).toBe(8);
    expect(result.previous.observedRecords).toBe(1);
  });

  test("rejects invalid dates and duplicate daily records instead of reporting false totals", async () => {
    const { ids, manager, insert } = await setup();
    for (const date of ["bad", "2026-02-30", "2026-13-12"]) {
      await expect(manager.query(api.home.getWeeklyActivity, { endDate: date })).rejects.toThrow(
        "valid end date",
      );
    }
    await insert(ids.pm, {});
    await insert(ids.pm, {});
    await expect(manager.query(api.home.getWeeklyActivity, { endDate: END })).rejects.toThrow(
      "Duplicate GitHub days",
    );
  });
});
