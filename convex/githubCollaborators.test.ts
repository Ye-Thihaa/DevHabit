/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { afterEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import schema from "./schema.js";
import type { Id } from "./_generated/dataModel";
const modules = import.meta.glob("./**/*.{js,ts}");
const collaborator = (id: number, login = `builder-${id}`) => ({
  id,
  login,
  type: "User",
  avatar_url: `https://avatars.githubusercontent.com/u/${id}`,
});
const response = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

async function setup() {
  const t = convexTest(schema, modules);
  const ids = await t.run(async (ctx) => {
    const pm = await ctx.db.insert("users", { email: "pm@example.com", name: "Manager" });
    const member = await ctx.db.insert("users", { email: "member@example.com", name: "Builder" });
    const outsider = await ctx.db.insert("users", { githubUsername: "builder-3" });
    await ctx.db.insert("authAccounts", { userId: pm, provider: "github", providerAccountId: "1" });
    await ctx.db.insert("authAccounts", {
      userId: member,
      provider: "github",
      providerAccountId: "2",
    });
    return { pm, member, outsider };
  });
  const pm = t.withIdentity({ subject: ids.pm });
  const { teamId: rawId } = await pm.mutation(api.teams.createTeam, { name: "Project" });
  const teamId = rawId as Id<"teams">;
  await t.run((ctx) =>
    ctx.db.patch(teamId, {
      githubRepoFullName: "school/project",
      githubCollaboratorAutoSync: true,
    }),
  );
  vi.stubEnv("GITHUB_TOKEN", "test-token");
  return {
    t,
    ids,
    teamId,
    pm,
    member: t.withIdentity({ subject: ids.member }),
    outsider: t.withIdentity({ subject: ids.outsider }),
  };
}

describe("automatic GitHub collaborators", () => {
  test("a shared deployment token cannot import an unrelated owner's repository", async () => {
    const { pm, teamId } = await setup();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async () => response([collaborator(2), collaborator(3)])),
    );
    await expect(pm.action(api.githubCollaborators.sync, { teamId })).rejects.toThrow(
      "owner's verified GitHub account",
    );
    expect(await pm.query(api.teams.getTeamRoster, { teamId })).toHaveLength(1);
  });

  test("enabling schedules automatic refresh and the indexed cron batch includes the team", async () => {
    const { t, pm, teamId } = await setup();
    await pm.mutation(api.githubCollaborators.setAutoSync, { teamId, enabled: false });
    expect(
      await t.query(internal.githubCollaborators.listEnabled, {
        paginationOpts: { numItems: 50, cursor: null },
      }),
    ).toMatchObject({ teamIds: [] });
    await pm.mutation(api.githubCollaborators.setAutoSync, { teamId, enabled: true });
    const batch = await t.query(internal.githubCollaborators.listEnabled, {
      paginationOpts: { numItems: 50, cursor: null },
    });
    expect(batch.teamIds).toEqual([teamId]);
    const jobs = await t.run((ctx) => ctx.db.system.query("_scheduled_functions").take(5));
    expect(jobs.some((job) => job.name === "githubCollaborators:syncTeam")).toBe(true);
  });
  test("imports, links verified accounts, skips bots and stays idempotent", async () => {
    const { pm, teamId } = await setup();
    const fetchMock = vi
      .fn()
      .mockImplementation(async () =>
        response([
          collaborator(1),
          collaborator(2),
          collaborator(3),
          { ...collaborator(9), type: "Bot" },
        ]),
      );
    vi.stubGlobal("fetch", fetchMock);
    expect(await pm.action(api.githubCollaborators.sync, { teamId })).toMatchObject({
      added: 2,
      linked: 1,
      waiting: 1,
      applied: true,
    });
    const roster: { githubLogin: string | null; status: string; email: string; role: string }[] =
      await pm.query(api.teams.getTeamRoster, { teamId });
    expect(roster).toHaveLength(3);
    expect(roster.find((row) => row.githubLogin === "builder-2")?.status).toBe("active");
    expect(roster.find((row) => row.githubLogin === "builder-3")?.status).toBe("pending");
    expect(roster.find((row) => row.githubLogin === "builder-3")?.email).toBe("");
    expect(roster.find((row) => row.githubLogin === "builder-1")?.role).toBe("pm");
    expect(await pm.action(api.githubCollaborators.sync, { teamId })).toMatchObject({
      added: 0,
      waiting: 1,
    });
    expect(await pm.query(api.teams.getTeamRoster, { teamId })).toHaveLength(3);
    expect(fetchMock.mock.calls[0]?.[0]).toContain(
      "/collaborators?affiliation=all&per_page=100&page=1",
    );
  });

  test("matching an editable username cannot claim access; verified OAuth ID can", async () => {
    const { t, pm, outsider, ids, teamId } = await setup();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async () => response([collaborator(1), collaborator(3)])),
    );
    await pm.action(api.githubCollaborators.sync, { teamId });
    expect(await outsider.mutation(api.githubCollaborators.claimMine, {})).toBe(0);
    expect(await outsider.query(api.teams.getMyTeams, {})).toEqual([]);
    await t.run((ctx) =>
      ctx.db.insert("authAccounts", {
        userId: ids.outsider,
        provider: "github",
        providerAccountId: "3",
      }),
    );
    expect(await outsider.mutation(api.githubCollaborators.claimMine, {})).toBe(1);
    expect(await outsider.mutation(api.githubCollaborators.claimMine, {})).toBe(0);
    expect(await outsider.query(api.teams.getMyTeams, {})).toHaveLength(1);
  });

  test("only a PM can enable or run sync or read its status", async () => {
    const { t, outsider, teamId } = await setup();
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    for (const client of [t, outsider]) {
      await expect(client.action(api.githubCollaborators.sync, { teamId })).rejects.toThrow();
      await expect(
        client.mutation(api.githubCollaborators.setAutoSync, { teamId, enabled: true }),
      ).rejects.toThrow();
      await expect(client.query(api.githubCollaborators.getStatus, { teamId })).rejects.toThrow();
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test("removes departed imported access while preserving manual memberships, PM and personal data", async () => {
    const { t, pm, member, ids, teamId } = await setup();
    const { inviteToken } = await pm.mutation(api.teams.inviteMember, {
      teamId,
      email: "member@example.com",
    });
    await member.mutation(api.teams.acceptInvite, { inviteToken });
    const importedId = await t.run(async (ctx) => {
      const id = await ctx.db.insert("users", { name: "Imported" });
      await ctx.db.insert("authAccounts", {
        userId: id,
        provider: "github",
        providerAccountId: "4",
      });
      return id;
    });
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockImplementation(async () =>
          response([collaborator(1), collaborator(2), collaborator(4)]),
        ),
    );
    await pm.action(api.githubCollaborators.sync, { teamId });
    const imported = t.withIdentity({ subject: importedId });
    await imported.mutation(api.checkIns.save, {
      teamId,
      workingOn: "Tests",
      blockedBy: "",
      needHelp: "",
    });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async () => response([collaborator(1)])),
    );
    expect(await pm.action(api.githubCollaborators.sync, { teamId })).toMatchObject({ removed: 1 });
    expect(await member.query(api.teams.getMyTeams, {})).toHaveLength(1);
    expect(await pm.query(api.teams.getTeamRoster, { teamId })).toHaveLength(2);
    await expect(imported.query(api.checkIns.getTeamUpdates, { teamId })).rejects.toThrow(
      "active member",
    );
    expect(await t.run((ctx) => ctx.db.get(importedId))).not.toBeNull();
    expect((await t.run((ctx) => ctx.db.get(ids.pm)))?.name).toBe("Manager");
  });

  test.each([401, 403, 404, 500])("HTTP %s never wipes the previous roster", async (status) => {
    const { pm, teamId } = await setup();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async () => response([collaborator(1), collaborator(3)])),
    );
    await pm.action(api.githubCollaborators.sync, { teamId });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async () => response({}, status)),
    );
    await expect(pm.action(api.githubCollaborators.sync, { teamId })).rejects.toThrow(
      `HTTP ${status}`,
    );
    expect(await pm.query(api.teams.getTeamRoster, { teamId })).toHaveLength(2);
    expect((await pm.query(api.githubCollaborators.getStatus, { teamId })).error).toContain(
      `HTTP ${status}`,
    );
  });

  test("requires a complete paginated result before changing the roster", async () => {
    const { pm, teamId } = await setup();
    const firstPage = Array.from({ length: 100 }, (_, index) => collaborator(index + 1));
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response(firstPage))
      .mockResolvedValueOnce(response({}, 403));
    vi.stubGlobal("fetch", fetchMock);
    await expect(pm.action(api.githubCollaborators.sync, { teamId })).rejects.toThrow("HTTP 403");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(await pm.query(api.teams.getTeamRoster, { teamId })).toHaveLength(1);
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(response(firstPage))
        .mockResolvedValueOnce(response([collaborator(101)])),
    );
    await expect(pm.action(api.githubCollaborators.sync, { teamId })).rejects.toThrow(
      "100 collaborators",
    );
    expect(await pm.query(api.teams.getTeamRoster, { teamId })).toHaveLength(1);
  });

  test("ignores stale snapshots after a newer sync, a pause or a repository change", async () => {
    const { t, pm, teamId } = await setup();
    const old = await t.mutation(internal.githubCollaborators.beginSync, { teamId });
    const latest = await t.mutation(internal.githubCollaborators.beginSync, { teamId });
    expect(old).not.toBeNull();
    expect(latest).not.toBeNull();
    const apply = (snapshot: { repo: string; version: number }) =>
      t.mutation(internal.githubCollaborators.applySnapshot, {
        teamId,
        ...snapshot,
        people: [
          { id: "1", login: "builder-1", avatarUrl: "" },
          { id: "3", login: "builder-3", avatarUrl: "" },
        ],
      });
    expect((await apply(old!)).applied).toBe(false);
    expect((await apply(latest!)).applied).toBe(true);
    await t.mutation(internal.githubCollaborators.recordFailure, {
      teamId,
      version: old!.version,
      message: "Old failure",
    });
    expect((await pm.query(api.githubCollaborators.getStatus, { teamId })).error).toBeNull();
    const paused = await t.mutation(internal.githubCollaborators.beginSync, { teamId });
    await pm.mutation(api.githubCollaborators.setAutoSync, { teamId, enabled: false });
    expect((await apply(paused!)).applied).toBe(false);
    await t.mutation(internal.teams.setTeamRepo, { teamId, fullName: "school/another" });
    expect(await pm.query(api.teams.getTeamRoster, { teamId })).toHaveLength(1);
    expect((await pm.query(api.githubCollaborators.getStatus, { teamId })).enabled).toBe(false);
  });

  test("old or paused pending imports cannot grant new access", async () => {
    const { t, ids, outsider, pm, teamId } = await setup();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async () => response([collaborator(1), collaborator(3)])),
    );
    await pm.action(api.githubCollaborators.sync, { teamId });
    await t.run(async (ctx) => {
      await ctx.db.insert("authAccounts", {
        userId: ids.outsider,
        provider: "github",
        providerAccountId: "3",
      });
      await ctx.db.patch(teamId, { githubCollaboratorLastSyncedAt: Date.now() - 31 * 60 * 1000 });
    });
    expect(await outsider.mutation(api.githubCollaborators.claimMine, {})).toBe(0);
    await t.run((ctx) =>
      ctx.db.patch(teamId, {
        githubCollaboratorLastSyncedAt: Date.now(),
        githubCollaboratorAutoSync: false,
      }),
    );
    expect(await outsider.mutation(api.githubCollaborators.claimMine, {})).toBe(0);
  });

  test("accepting a manual invitation after import does not duplicate the membership", async () => {
    const { t, pm, member, ids, teamId } = await setup();
    const { inviteToken } = await pm.mutation(api.teams.inviteMember, {
      teamId,
      email: "member@example.com",
    });
    // Make the initial import precede this account's GitHub OAuth link.
    await t.run(async (ctx) => {
      const accounts = await ctx.db
        .query("authAccounts")
        .withIndex("userIdAndProvider", (q) => q.eq("userId", ids.member).eq("provider", "github"))
        .take(1);
      await ctx.db.delete(accounts[0]!._id);
    });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async () => response([collaborator(1), collaborator(2)])),
    );
    await pm.action(api.githubCollaborators.sync, { teamId });
    await t.run((ctx) =>
      ctx.db.insert("authAccounts", {
        userId: ids.member,
        provider: "github",
        providerAccountId: "2",
      }),
    );
    await member.mutation(api.githubCollaborators.claimMine, {});
    await member.mutation(api.teams.acceptInvite, { inviteToken });
    const roster: { source: string; email: string }[] = await pm.query(api.teams.getTeamRoster, {
      teamId,
    });
    expect(roster).toHaveLength(2);
    expect(roster.find((row) => row.email === "member@example.com")?.source).toBe("manual");
  });
});
