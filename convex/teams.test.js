import { convexTest } from "convex-test";
import { afterEach, describe, expect, test, vi } from "vitest";
import { ConvexError } from "convex/values";
import { api } from "./_generated/api";
import schema from "./schema";
import { shiftDateString } from "./lib/stats.js";

function jsonResponse(body, { ok = true, status = 200 } = {}) {
  return {
    ok,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
  };
}

// getAuthUserId() just reads identity.subject, so a fake identity whose
// subject equals a real users._id is enough to act as that user in tests.
async function signInAs(t, userId) {
  return t.withIdentity({ subject: userId });
}

async function makeUser(t, fields = {}) {
  return await t.run(async (ctx) => ctx.db.insert("users", fields));
}

const TODAY = new Date().toISOString().slice(0, 10);

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("createTeam", () => {
  test("creates the team and makes the creator its pm", async () => {
    const t = convexTest(schema);
    const pmId = await makeUser(t, { email: "pm@example.com" });
    const asPm = await signInAs(t, pmId);

    const { teamId } = await asPm.mutation(api.teams.createTeam, { name: "Rocket" });
    const teams = await asPm.query(api.teams.getMyTeams, {});

    expect(teams).toEqual([{ teamId, name: "Rocket", role: "pm", githubRepoFullName: null }]);
  });

  test("rejects an empty name", async () => {
    const t = convexTest(schema);
    const pmId = await makeUser(t);
    const asPm = await signInAs(t, pmId);
    await expect(asPm.mutation(api.teams.createTeam, { name: "   " })).rejects.toThrow(ConvexError);
  });
});

describe("deleteTeam", () => {
  test("pm can delete the team, which removes it and every membership row", async () => {
    const t = convexTest(schema);
    const pmId = await makeUser(t);
    const asPm = await signInAs(t, pmId);
    const { teamId } = await asPm.mutation(api.teams.createTeam, { name: "Rocket" });
    await asPm.mutation(api.teams.inviteMember, { teamId, email: "dev@example.com" });

    const result = await asPm.mutation(api.teams.deleteTeam, { teamId });
    expect(result.deletedMembers).toBe(2); // pm + the pending invite

    expect(await asPm.query(api.teams.getMyTeams, {})).toEqual([]);
    await t.run(async (ctx) => {
      expect(await ctx.db.get(teamId)).toBeNull();
      const remaining = await ctx.db
        .query("teamMembers")
        .withIndex("by_team", (q) => q.eq("teamId", teamId))
        .collect();
      expect(remaining).toEqual([]);
    });
  });

  test("a non-pm member cannot delete the team", async () => {
    const t = convexTest(schema);
    const pmId = await makeUser(t);
    const asPm = await signInAs(t, pmId);
    const { teamId } = await asPm.mutation(api.teams.createTeam, { name: "Rocket" });

    const memberId = await makeUser(t);
    await t.run(async (ctx) => {
      await ctx.db.insert("teamMembers", {
        teamId,
        email: "dev@example.com",
        userId: memberId,
        role: "member",
        status: "active",
        invitedAt: Date.now(),
        joinedAt: Date.now(),
      });
    });

    const asMember = await signInAs(t, memberId);
    await expect(asMember.mutation(api.teams.deleteTeam, { teamId })).rejects.toThrow(ConvexError);

    // Confirm it really wasn't deleted.
    expect(await asPm.query(api.teams.getMyTeams, {})).toHaveLength(1);
  });
});

describe("invite + accept flow", () => {
  test("a pending invite becomes an active member on accept", async () => {
    const t = convexTest(schema);
    const pmId = await makeUser(t, { email: "pm@example.com" });
    const asPm = await signInAs(t, pmId);
    const { teamId } = await asPm.mutation(api.teams.createTeam, { name: "Rocket" });

    const { inviteToken } = await asPm.mutation(api.teams.inviteMember, {
      teamId,
      email: "dev@example.com",
    });
    expect(inviteToken).toBeTruthy();

    const memberId = await makeUser(t, { email: "dev@example.com" });
    const asMember = await signInAs(t, memberId);
    const result = await asMember.mutation(api.teams.acceptInvite, { inviteToken });
    expect(result.teamId).toBe(teamId);

    const roster = await asPm.query(api.teams.getTeamRoster, { teamId });
    const joined = roster.find((r) => r.email === "dev@example.com");
    expect(joined.status).toBe("active");
    expect(joined.role).toBe("member");
  });

  test("an invite token can't be reused after accepting", async () => {
    const t = convexTest(schema);
    const pmId = await makeUser(t);
    const asPm = await signInAs(t, pmId);
    const { teamId } = await asPm.mutation(api.teams.createTeam, { name: "Rocket" });
    const { inviteToken } = await asPm.mutation(api.teams.inviteMember, {
      teamId,
      email: "dev@example.com",
    });

    const member1 = await makeUser(t);
    await (await signInAs(t, member1)).mutation(api.teams.acceptInvite, { inviteToken });

    const member2 = await makeUser(t);
    await expect(
      (await signInAs(t, member2)).mutation(api.teams.acceptInvite, { inviteToken }),
    ).rejects.toThrow(ConvexError);
  });

  test("only the pm can invite", async () => {
    const t = convexTest(schema);
    const pmId = await makeUser(t);
    const asPm = await signInAs(t, pmId);
    const { teamId } = await asPm.mutation(api.teams.createTeam, { name: "Rocket" });

    const outsiderId = await makeUser(t);
    const asOutsider = await signInAs(t, outsiderId);
    await expect(
      asOutsider.mutation(api.teams.inviteMember, { teamId, email: "dev@example.com" }),
    ).rejects.toThrow(ConvexError);
  });

  test("sendInviteEmail falls back to returning the join link when no RESEND_API_KEY is set", async () => {
    vi.stubEnv("SITE_URL", "https://devhabit.example/");
    vi.stubEnv("RESEND_API_KEY", "");
    const t = convexTest(schema);
    const pmId = await makeUser(t);
    const asPm = await signInAs(t, pmId);
    const { teamId } = await asPm.mutation(api.teams.createTeam, { name: "Rocket" });
    const { inviteToken } = await asPm.mutation(api.teams.inviteMember, {
      teamId,
      email: "dev@example.com",
    });

    const result = await asPm.action(api.teams.sendInviteEmail, {
      teamId,
      inviteToken,
      joinUrl: "https://example.com/join-team?token=abc",
    });
    expect(result).toMatchObject({
      sent: false,
      joinUrl: `https://devhabit.example/join-team?token=${inviteToken}`,
    });
  });

  test("email only contains the configured destination and escaped team name", async () => {
    vi.stubEnv("SITE_URL", "https://devhabit.example");
    vi.stubEnv("RESEND_API_KEY", "test");
    const send = vi.fn().mockResolvedValue(jsonResponse({}));
    vi.stubGlobal("fetch", send);
    const t = convexTest(schema);
    const pm = await signInAs(t, await makeUser(t));
    const { teamId } = await pm.mutation(api.teams.createTeam, { name: "<b>Rocket</b>" });
    const { inviteToken } = await pm.mutation(api.teams.inviteMember, {
      teamId,
      email: "dev@example.com",
    });
    await pm.action(api.teams.sendInviteEmail, {
      teamId,
      inviteToken,
      joinUrl: "https://other.example/",
    });
    const { html } = JSON.parse(send.mock.calls[0][1].body);
    expect(html).toContain("&lt;b&gt;Rocket&lt;/b&gt;");
    expect(html).toContain(`href="https://devhabit.example/join-team?token=${inviteToken}"`);
    expect(html).not.toContain("other.example");
  });
});

describe("getTeamOverview — privacy boundary", () => {
  test("pages through active members without omitting or duplicating anyone", async () => {
    const t = convexTest(schema);
    const pm = await signInAs(t, await makeUser(t, { email: "pm@example.com" }));
    const { teamId } = await pm.mutation(api.teams.createTeam, { name: "Large team" });
    await t.run(async (ctx) => {
      for (let i = 0; i < 51; i++) {
        const userId = await ctx.db.insert("users", {});
        await ctx.db.insert("teamMembers", {
          userId,
          teamId,
          email: i + "@example.com",
          role: "member",
          status: i === 50 ? "pending" : "active",
          invitedAt: Date.now(),
        });
      }
    });
    const first = await pm.query(api.teams.getTeamOverview, { teamId });
    const second = await pm.query(api.teams.getTeamOverview, { teamId, cursor: first.nextCursor });
    const third = await pm.query(api.teams.getTeamOverview, { teamId, cursor: second.nextCursor });
    expect([first, second, third].map((p) => p.members.length)).toEqual([25, 25, 1]);
    expect(third.nextCursor).toBeNull();
    const emails = new Set([first, second, third].flatMap((p) => p.members.map((m) => m.email)));
    expect(emails.size).toBe(51);
    expect(emails.has("50@example.com")).toBe(false);
  });

  test("never returns self-reported fields or the raw burnout score/components", async () => {
    const t = convexTest(schema);
    const pmId = await makeUser(t);
    const asPm = await signInAs(t, pmId);
    const { teamId } = await asPm.mutation(api.teams.createTeam, { name: "Rocket" });

    const memberId = await makeUser(t);
    await t.run(async (ctx) => {
      await ctx.db.insert("teamMembers", {
        teamId,
        email: "dev@example.com",
        userId: memberId,
        role: "member",
        status: "active",
        invitedAt: Date.now(),
        joinedAt: Date.now(),
      });
      for (let i = 0; i < 20; i++) {
        const date = shiftDateString(TODAY, -i);
        await ctx.db.insert("dailyLogs", {
          userId: memberId,
          date,
          codingHours: 5,
          sleepHours: 4.5, // deliberately low — would hint at burnout if leaked
          problemsSolved: 1,
        });
        await ctx.db.insert("githubDaily", {
          userId: memberId,
          date,
          commits: 4,
          pullRequestsOpened: 0,
          issuesOpened: 0,
          reviews: 1,
          detailLevel: "calendar",
          fetchedAt: Date.now(),
        });
      }
    });

    const overview = await asPm.query(api.teams.getTeamOverview, { teamId });
    const serialized = JSON.stringify(overview);

    expect(serialized).not.toMatch(/sleepHours/);
    expect(serialized).not.toMatch(/"score"|"components"/);

    const memberRow = overview.members.find((m) => m.email === "dev@example.com");
    expect(memberRow.commits).toBe(28); // 7-day overview window × 4 commits/day
    expect(memberRow.codingHours).toBe(0);
    expect(memberRow.hasMeasuredTime).toBe(false);
    expect(["low", "moderate", "high", null]).toContain(memberRow.burnoutLevel);
  });

  test("manual logs, zero activity, migrated and seeded rows do not count as measured activity", async () => {
    const t = convexTest(schema);
    const userId = await makeUser(t);
    const pm = await signInAs(t, userId);
    const { teamId } = await pm.mutation(api.teams.createTeam, { name: "Rocket" });
    await t.run(async (ctx) => {
      for (const i of [0, 1, 2]) {
        const date = shiftDateString(TODAY, -i);
        await ctx.db.insert("dailyLogs", { userId, date, sleepHours: 8, codingHours: 4 });
        await ctx.db.insert("wakatimeDaily", {
          userId,
          date,
          codingSeconds: i === 1 ? 3600 : 0,
          isSeeded: i === 1,
          fetchedAt: 0,
        });
        await ctx.db.insert("githubDaily", {
          userId,
          date,
          commits: i,
          reviews: i,
          issuesOpened: 0,
          pullRequestsOpened: 0,
          isSeeded: i === 1,
          detailLevel: i === 2 ? "migrated" : "calendar",
          fetchedAt: 0,
        });
      }
    });
    const result = await pm.query(api.teams.getTeamOverview, { teamId });
    expect(result.members[0]).toMatchObject({
      codingHours: 0,
      daysActive: 0,
      commits: 0,
      reviews: 0,
      hasMeasuredTime: false,
    });
  });

  test("scopes coding hours to the linked repo's WakaTime project once one is linked", async () => {
    const t = convexTest(schema);
    vi.stubEnv("GITHUB_TOKEN", "gh-test");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({ full_name: "acme/widgets" })));

    const pmId = await makeUser(t);
    const asPm = await signInAs(t, pmId);
    const { teamId } = await asPm.mutation(api.teams.createTeam, { name: "Rocket" });

    const memberId = await makeUser(t);
    await t.run(async (ctx) => {
      await ctx.db.insert("teamMembers", {
        teamId,
        email: "dev@example.com",
        userId: memberId,
        role: "member",
        status: "active",
        invitedAt: Date.now(),
        joinedAt: Date.now(),
      });
      for (let i = 0; i < 3; i++) {
        const date = shiftDateString(TODAY, -i);
        await ctx.db.insert("wakatimeDaily", {
          userId: memberId,
          date,
          codingSeconds: 7200,
          projects: [
            { name: "widgets", seconds: 3600 }, // matches the linked repo's short name
            { name: "side-project", seconds: 3600 }, // unrelated project — must be excluded
          ],
          fetchedAt: Date.now(),
        });
      }
    });

    // Before linking a repo, coding hours are the member's total.
    const beforeLink = await asPm.query(api.teams.getTeamOverview, { teamId });
    const before = beforeLink.members.find((m) => m.email === "dev@example.com");
    expect(before.codingHoursScope).toBe("all");
    expect(before.daysActive).toBe(3);
    expect(before.codingHours).toBeCloseTo(6, 5); // 3 days × 7200s total

    await asPm.action(api.teams.linkGithubRepo, { teamId, ownerRepo: "acme/widgets" });

    const afterLink = await asPm.query(api.teams.getTeamOverview, { teamId });
    const after = afterLink.members.find((m) => m.email === "dev@example.com");
    expect(after.codingHoursScope).toBe("repo");
    expect(after.codingHours).toBeCloseTo(3, 5); // 3 days × 3600s in "widgets" only
    expect(afterLink.repoShortName).toBe("widgets");
  });

  test("a non-pm member cannot read the overview", async () => {
    const t = convexTest(schema);
    const pmId = await makeUser(t);
    const asPm = await signInAs(t, pmId);
    const { teamId } = await asPm.mutation(api.teams.createTeam, { name: "Rocket" });

    const memberId = await makeUser(t);
    await t.run(async (ctx) => {
      await ctx.db.insert("teamMembers", {
        teamId,
        email: "dev@example.com",
        userId: memberId,
        role: "member",
        status: "active",
        invitedAt: Date.now(),
        joinedAt: Date.now(),
      });
    });

    const asMember = await signInAs(t, memberId);
    await expect(asMember.query(api.teams.getTeamOverview, { teamId })).rejects.toThrow(
      ConvexError,
    );
  });
});

describe("GitHub repo linking", () => {
  test.each([
    ["42", true],
    ["43", false],
    [null, false],
  ])("creation requires verified token owner %s", async (providerAccountId, permitted) => {
    const t = convexTest(schema);
    const userId = await makeUser(t, { githubUsername: "owner" });
    const pm = await signInAs(t, userId);
    if (providerAccountId)
      await t.run((ctx) =>
        ctx.db.insert("authAccounts", { userId, provider: "github", providerAccountId }),
      );
    const { teamId } = await pm.mutation(api.teams.createTeam, { name: "Rocket" });
    vi.stubEnv("GITHUB_TOKEN", "fake");
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ id: 42, login: "owner" }))
      .mockResolvedValueOnce(jsonResponse({ full_name: "owner/widgets" }));
    vi.stubGlobal("fetch", fetchMock);
    const result = pm.action(api.teams.createGithubRepo, { teamId, name: "widgets" });
    if (permitted) {
      await expect(result).resolves.toEqual({ fullName: "owner/widgets" });
      expect(fetchMock).toHaveBeenCalledWith(
        "https://api.github.com/user/repos",
        expect.objectContaining({ method: "POST" }),
      );
    } else {
      await expect(result).rejects.toThrow(ConvexError);
      expect(fetchMock).toHaveBeenCalledTimes(providerAccountId ? 1 : 0);
    }
  });
  test.each([
    " https://github.com/Ye-Thihaa/DevHabit.git ",
    "https://github.com/Ye-Thihaa/DevHabit/",
    "git@github.com:Ye-Thihaa/DevHabit.git",
    "Ye-Thihaa/DevHabit",
  ])("normalizes %s before calling GitHub and storing the link", async (ownerRepo) => {
    const t = convexTest(schema);
    vi.stubEnv("GITHUB_TOKEN", "gh-test");
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ full_name: "Ye-Thihaa/DevHabit" }));
    vi.stubGlobal("fetch", fetchMock);
    const asPm = await signInAs(t, await makeUser(t));
    const { teamId } = await asPm.mutation(api.teams.createTeam, { name: "Rocket" });
    expect(await asPm.action(api.teams.linkGithubRepo, { teamId, ownerRepo })).toEqual({
      fullName: "Ye-Thihaa/DevHabit",
    });
    expect(fetchMock.mock.calls[0][0]).toBe("https://api.github.com/repos/Ye-Thihaa/DevHabit");
    expect((await asPm.query(api.teams.getMyTeams, {}))[0].githubRepoFullName).toBe(
      "Ye-Thihaa/DevHabit",
    );
  });

  test.each([
    "https://example.com/acme/widgets",
    "https://github.com/acme/widgets/tree/main",
    "acme/../widgets",
    "acme/widgets?bad=1",
    "https://github.com/acme",
    "https://user:password@github.com/acme/widgets",
  ])("rejects malformed input %s before requesting GitHub", async (ownerRepo) => {
    const t = convexTest(schema);
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const asPm = await signInAs(t, await makeUser(t));
    const { teamId } = await asPm.mutation(api.teams.createTeam, { name: "Rocket" });
    await expect(asPm.action(api.teams.linkGithubRepo, { teamId, ownerRepo })).rejects.toThrow(
      "Enter owner/repo",
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test.each([404, 401])(
    "does not store a link when GitHub denies access with HTTP %s",
    async (status) => {
      const t = convexTest(schema);
      vi.stubEnv("GITHUB_TOKEN", "gh-test");
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({}, { ok: false, status })));
      const asPm = await signInAs(t, await makeUser(t));
      const { teamId } = await asPm.mutation(api.teams.createTeam, { name: "Rocket" });
      await expect(
        asPm.action(api.teams.linkGithubRepo, {
          teamId,
          ownerRepo: "https://github.com/acme/widgets.git",
        }),
      ).rejects.toThrow(status === 401 ? "GITHUB_TOKEN (HTTP 401)" : '"acme/widgets"');
      expect((await asPm.query(api.teams.getMyTeams, {}))[0].githubRepoFullName).toBeNull();
    },
  );

  test("links an existing repo the token can see", async () => {
    const t = convexTest(schema);
    vi.stubEnv("GITHUB_TOKEN", "gh-test");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({ full_name: "acme/widgets" })));

    const pmId = await makeUser(t);
    const asPm = await signInAs(t, pmId);
    const { teamId } = await asPm.mutation(api.teams.createTeam, { name: "Rocket" });

    const result = await asPm.action(api.teams.linkGithubRepo, {
      teamId,
      ownerRepo: "acme/widgets",
    });
    expect(result).toEqual({ fullName: "acme/widgets" });

    const teams = await asPm.query(api.teams.getMyTeams, {});
    expect(teams[0].githubRepoFullName).toBe("acme/widgets");
  });

  test("a non-pm cannot link a repo", async () => {
    const t = convexTest(schema);
    vi.stubEnv("GITHUB_TOKEN", "gh-test");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({ full_name: "acme/widgets" })));

    const pmId = await makeUser(t);
    const asPm = await signInAs(t, pmId);
    const { teamId } = await asPm.mutation(api.teams.createTeam, { name: "Rocket" });

    const outsiderId = await makeUser(t);
    const asOutsider = await signInAs(t, outsiderId);
    await expect(
      asOutsider.action(api.teams.linkGithubRepo, { teamId, ownerRepo: "acme/widgets" }),
    ).rejects.toThrow(ConvexError);
  });
});
