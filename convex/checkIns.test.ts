/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { describe, expect, test } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema.js";
import type { SharedTeamUpdates } from "./checkIns";

const modules = import.meta.glob("./**/*.{js,ts}");
async function setup() {
  const t = convexTest(schema, modules);
  const ids = await t.run(async (ctx) => ({
    pm: await ctx.db.insert("users", { name: "Manager", wakatimeApiKey: "private-secret" }),
    member: await ctx.db.insert("users", { name: "Builder" }),
    other: await ctx.db.insert("users", { name: "Outside" }),
  }));
  const pm = t.withIdentity({ subject: ids.pm });
  const member = t.withIdentity({ subject: ids.member });
  const other = t.withIdentity({ subject: ids.other });
  const { teamId } = await pm.mutation(api.teams.createTeam, { name: "Our project" });
  const membershipId = await t.run((ctx) =>
    ctx.db.insert("teamMembers", {
      teamId,
      userId: ids.member,
      email: "member@example.com",
      status: "active",
      role: "member",
      invitedAt: 1,
    }),
  );
  return { t, ids, pm, member, other, teamId, membershipId };
}
const answers = {
  workingOn: "Login page",
  blockedBy: "Need test credentials",
  needHelp: "Mobile testing",
};

describe("shared team check-ins", () => {
  test("requires active membership for every read and write", async () => {
    const { t, ids, other, member, teamId, membershipId } = await setup();
    for (const client of [t, other]) {
      await expect(client.query(api.checkIns.getTeamUpdates, { teamId })).rejects.toThrow();
      await expect(client.mutation(api.checkIns.save, { teamId, ...answers })).rejects.toThrow();
      await expect(client.mutation(api.checkIns.removeMine, { teamId })).rejects.toThrow();
    }
    await t.run((ctx) => ctx.db.patch(membershipId, { status: "pending" }));
    await expect(member.mutation(api.checkIns.save, { teamId, ...answers })).rejects.toThrow(
      "active member",
    );
    await t.run((ctx) => ctx.db.patch(membershipId, { status: "active" }));
    await member.mutation(api.checkIns.save, { teamId, ...answers });
    await t.run((ctx) => ctx.db.delete(membershipId));
    await expect(member.query(api.checkIns.getTeamUpdates, { teamId })).rejects.toThrow(
      "active member",
    );
    const pm = t.withIdentity({ subject: ids.pm });
    expect((await pm.query(api.checkIns.getTeamUpdates, { teamId })).entries).toHaveLength(0);
  });

  test("members share updates, edit only their own single entry and remove only their own", async () => {
    const { ids, pm, member, teamId } = await setup();
    await pm.mutation(api.checkIns.save, {
      teamId,
      workingOn: "Planning",
      blockedBy: "",
      needHelp: "",
    });
    await member.mutation(api.checkIns.save, { teamId, ...answers });
    await member.mutation(api.checkIns.save, {
      teamId,
      ...answers,
      blockedBy: "",
      workingOn: "  Tests ready  ",
    });
    const result: SharedTeamUpdates = await pm.query(api.checkIns.getTeamUpdates, { teamId });
    expect(result.entries).toHaveLength(2);
    expect(result.entries.find((entry) => entry.userId === ids.member)?.workingOn).toBe(
      "Tests ready",
    );
    expect(result.entries.find((entry) => entry.userId === ids.pm)?.workingOn).toBe("Planning");
    expect(result.entries.find((entry) => entry.userId === ids.pm)?.isOwn).toBe(true);
    expect(result.entries.find((entry) => entry.userId === ids.member)?.isOwn).toBe(false);
    expect(result.entries.map((entry) => entry.updatedAt)).toEqual(
      [...result.entries.map((entry) => entry.updatedAt)].sort((a, b) => b - a),
    );
    expect(JSON.stringify(result)).not.toContain("private-secret");
    expect(JSON.stringify(result)).not.toContain("member@example.com");
    await member.mutation(api.checkIns.removeMine, { teamId });
    const remaining: SharedTeamUpdates = await pm.query(api.checkIns.getTeamUpdates, { teamId });
    expect(remaining.entries.map((entry) => entry.userId)).toEqual([ids.pm]);
    await member.mutation(api.checkIns.removeMine, { teamId });
    expect((await member.query(api.checkIns.getTeamUpdates, { teamId })).entries).toHaveLength(1);
  });

  test("keeps teams separate and does not accept an impersonated user id", async () => {
    const { pm, member, other, teamId, ids } = await setup();
    const { teamId: otherTeam } = await other.mutation(api.teams.createTeam, {
      name: "Another project",
    });
    await other.mutation(api.checkIns.save, {
      teamId: otherTeam,
      ...answers,
      workingOn: "Other team secret",
    });
    await expect(pm.query(api.checkIns.getTeamUpdates, { teamId: otherTeam })).rejects.toThrow(
      "active member",
    );
    await expect(
      member.mutation(api.checkIns.save, { teamId, ...answers, userId: ids.pm } as never),
    ).rejects.toThrow();
    expect((await pm.query(api.checkIns.getTeamUpdates, { teamId })).entries).toEqual([]);
  });

  test("validates blank and oversized answers without losing the saved check-in", async () => {
    const { member, teamId } = await setup();
    await member.mutation(api.checkIns.save, { teamId, ...answers });
    await expect(
      member.mutation(api.checkIns.save, { teamId, workingOn: "  ", blockedBy: "", needHelp: "" }),
    ).rejects.toThrow("at least one");
    await expect(
      member.mutation(api.checkIns.save, { teamId, ...answers, workingOn: "x".repeat(281) }),
    ).rejects.toThrow("280");
    const result = await member.query(api.checkIns.getTeamUpdates, { teamId });
    expect(result.entries[0]?.workingOn).toBe(answers.workingOn);
    await member.mutation(api.checkIns.save, {
      teamId,
      workingOn: "  Fixed\u0000 tests  ",
      blockedBy: "",
      needHelp: "",
    });
    expect(
      (await member.query(api.checkIns.getTeamUpdates, { teamId })).entries[0]?.workingOn,
    ).toBe("Fixed tests");
  });

  test("team deletion removes shared check-ins with the team overlay", async () => {
    const { pm, member, teamId, t } = await setup();
    await member.mutation(api.checkIns.save, { teamId, ...answers });
    await pm.mutation(api.teams.deleteTeam, { teamId });
    await t.run(async (ctx) => {
      expect(
        await ctx.db
          .query("teamCheckIns")
          .withIndex("by_team_and_user", (q) => q.eq("teamId", teamId))
          .take(1),
      ).toEqual([]);
    });
  });
});
