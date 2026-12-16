import { getAuthUserId } from "@convex-dev/auth/server";
import { paginationOptsValidator } from "convex/server";
import { ConvexError, v, type Infer } from "convex/values";
import {
  action,
  internalAction,
  internalMutation,
  internalQuery,
  mutation,
  query,
  type ActionCtx,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { normalizeGithubRepo } from "./lib/githubRepo";

const personValidator = v.object({ id: v.string(), login: v.string(), avatarUrl: v.string() });
type Person = Infer<typeof personValidator>;
const resultValidator = v.object({
  added: v.number(),
  linked: v.number(),
  waiting: v.number(),
  removed: v.number(),
  applied: v.boolean(),
});
type SyncResult = Infer<typeof resultValidator>;
const emptyResult: SyncResult = { added: 0, linked: 0, waiting: 0, removed: 0, applied: false };

async function requirePm(ctx: QueryCtx | MutationCtx, teamId: Id<"teams">) {
  const userId = await getAuthUserId(ctx);
  if (!userId) throw new ConvexError("Not signed in");
  const roster = await ctx.db
    .query("teamMembers")
    .withIndex("by_team", (q) => q.eq("teamId", teamId))
    .take(101);
  if (!roster.some((row) => row.userId === userId && row.status === "active" && row.role === "pm"))
    throw new ConvexError("Only the project manager can sync collaborators");
  const team = await ctx.db.get(teamId);
  if (!team) throw new ConvexError("Team not found");
  return team;
}

export const getStatus = query({
  args: { teamId: v.id("teams") },
  returns: v.object({
    enabled: v.union(v.boolean(), v.null()),
    lastSyncedAt: v.union(v.number(), v.null()),
    error: v.union(v.string(), v.null()),
  }),
  handler: async (ctx, { teamId }) => {
    const team = await requirePm(ctx, teamId);
    return {
      enabled: team.githubCollaboratorAutoSync ?? null,
      lastSyncedAt: team.githubCollaboratorLastSyncedAt ?? null,
      error: team.githubCollaboratorSyncError ?? null,
    };
  },
});

export const setAutoSync = mutation({
  args: { teamId: v.id("teams"), enabled: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { teamId, enabled }) => {
    const team = await requirePm(ctx, teamId);
    if (enabled && !normalizeGithubRepo(team.githubRepoFullName ?? ""))
      throw new ConvexError("Link a GitHub repository first");
    if (team.githubCollaboratorAutoSync === enabled) return null;
    await ctx.db.patch(teamId, {
      githubCollaboratorAutoSync: enabled,
      githubCollaboratorSyncVersion: (team.githubCollaboratorSyncVersion ?? 0) + 1,
    });
    if (enabled) await ctx.scheduler.runAfter(0, internal.githubCollaborators.syncTeam, { teamId });
    return null;
  },
});

export const assertPm = internalQuery({
  args: { teamId: v.id("teams") },
  returns: v.null(),
  handler: async (ctx, { teamId }) => {
    await requirePm(ctx, teamId);
    return null;
  },
});

const snapshotValidator = v.object({ repo: v.string(), version: v.number() });
type Snapshot = Infer<typeof snapshotValidator>;
export const beginSync = internalMutation({
  args: { teamId: v.id("teams") },
  returns: v.union(snapshotValidator, v.null()),
  handler: async (ctx, { teamId }): Promise<Snapshot | null> => {
    const team = await ctx.db.get(teamId);
    if (!team || team.githubCollaboratorAutoSync !== true) return null;
    const repo = normalizeGithubRepo(team.githubRepoFullName ?? "");
    if (!repo) return null;
    const version = (team.githubCollaboratorSyncVersion ?? 0) + 1;
    await ctx.db.patch(teamId, { githubCollaboratorSyncVersion: version });
    return { repo, version };
  },
});

export const applySnapshot = internalMutation({
  args: {
    teamId: v.id("teams"),
    repo: v.string(),
    version: v.number(),
    people: v.array(personValidator),
  },
  returns: resultValidator,
  handler: async (ctx, { teamId, repo, version, people }): Promise<SyncResult> => {
    const team = await ctx.db.get(teamId);
    if (
      !team ||
      team.githubCollaboratorAutoSync !== true ||
      team.githubRepoFullName !== repo ||
      team.githubCollaboratorSyncVersion !== version
    )
      return emptyResult;
    const uniquePeople = [...new Map(people.map((person) => [person.id, person])).values()];
    if (uniquePeople.length > 100)
      throw new ConvexError("Automatic team sync supports up to 100 collaborators");
    const roster = await ctx.db
      .query("teamMembers")
      .withIndex("by_team", (q) => q.eq("teamId", teamId))
      .take(101);
    if (roster.length > 100) throw new ConvexError("This team has more than 100 roster entries");
    const currentIds = new Set(uniquePeople.map((person) => person.id));
    // A shared deployment token must not let an unrelated app user import
    // someone else's repository and gain access to their account-wide metrics.
    const ownerAccount = await ctx.db
      .query("authAccounts")
      .withIndex("userIdAndProvider", (q) => q.eq("userId", team.ownerId).eq("provider", "github"))
      .unique();
    if (!ownerAccount || !currentIds.has(ownerAccount.providerAccountId))
      throw new ConvexError(
        "The team owner's verified GitHub account must be a collaborator on the linked repository. The existing roster was kept.",
      );
    let removed = 0;
    for (const member of roster) {
      if (
        member.githubManaged &&
        member.role !== "pm" &&
        (!member.githubAccountId || !currentIds.has(member.githubAccountId))
      ) {
        await ctx.db.delete(member._id);
        removed++;
      }
    }
    const remaining = roster.filter(
      (member) =>
        !member.githubManaged ||
        member.role === "pm" ||
        (member.githubAccountId && currentIds.has(member.githubAccountId)),
    );
    let added = 0,
      linked = 0,
      waiting = 0;
    for (const person of uniquePeople) {
      const account = await ctx.db
        .query("authAccounts")
        .withIndex("providerAndAccountId", (q) =>
          q.eq("provider", "github").eq("providerAccountId", person.id),
        )
        .unique();
      const user = account ? await ctx.db.get(account.userId) : null;
      const existing =
        (account
          ? remaining.find((row) => row.userId === account.userId && row.status === "active")
          : undefined) ??
        remaining.find((row) => row.githubAccountId === person.id) ??
        (user?.email
          ? remaining.find(
              (row) =>
                !row.userId &&
                !row.githubManaged &&
                row.email.toLowerCase() === user.email?.toLowerCase(),
            )
          : undefined);
      const metadata = {
        githubAccountId: person.id,
        githubLogin: person.login,
        githubAvatarUrl: person.avatarUrl,
      };
      if (existing) {
        if (existing.status === "pending" && account) {
          await ctx.db.patch(existing._id, {
            ...metadata,
            userId: account.userId,
            email: user?.email ?? existing.email,
            status: "active",
            joinedAt: Date.now(),
            inviteToken: undefined,
          });
          linked++;
        } else await ctx.db.patch(existing._id, metadata);
        if (existing.status === "pending" && !account) waiting++;
      } else {
        if (remaining.length + added >= 100)
          throw new ConvexError("Sync would exceed the team's 100-member limit");
        await ctx.db.insert("teamMembers", {
          teamId,
          email: user?.email ?? "",
          ...(account ? { userId: account.userId, joinedAt: Date.now() } : {}),
          role: "member",
          status: account ? "active" : "pending",
          invitedAt: Date.now(),
          githubManaged: true,
          githubSourceRepo: repo,
          ...metadata,
        });
        added++;
        if (account) linked++;
        else waiting++;
      }
    }
    await ctx.db.patch(teamId, {
      githubCollaboratorLastSyncedAt: Date.now(),
      githubCollaboratorSyncError: undefined,
    });
    return { added, linked, waiting, removed, applied: true };
  },
});

export const recordFailure = internalMutation({
  args: { teamId: v.id("teams"), version: v.number(), message: v.string() },
  returns: v.null(),
  handler: async (ctx, { teamId, version, message }) => {
    const team = await ctx.db.get(teamId);
    if (team?.githubCollaboratorSyncVersion === version && team.githubCollaboratorAutoSync === true)
      await ctx.db.patch(teamId, { githubCollaboratorSyncError: message.slice(0, 400) });
    return null;
  },
});

async function performSync(ctx: ActionCtx, teamId: Id<"teams">): Promise<SyncResult> {
  const snapshot: Snapshot | null = await ctx.runMutation(internal.githubCollaborators.beginSync, {
    teamId,
  });
  if (!snapshot) return emptyResult;
  try {
    const token = process.env.GITHUB_TOKEN;
    if (!token)
      throw new ConvexError(
        "Set GITHUB_TOKEN in Convex so it can read this repository's collaborators.",
      );
    const people: Person[] = [];
    // Fetch the complete list before making any roster changes. Do not silently
    // treat a missing page or denied access as an empty list/removal request.
    for (let page = 1; page <= 2; page++) {
      const response = await fetch(
        `https://api.github.com/repos/${snapshot.repo}/collaborators?affiliation=all&per_page=100&page=${page}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/vnd.github+json",
            "X-GitHub-Api-Version": "2026-03-10",
          },
          signal: AbortSignal.timeout(15000),
        },
      );
      if (!response.ok)
        throw new ConvexError(
          `GitHub collaborator sync failed (HTTP ${response.status}). Check GITHUB_TOKEN access to ${snapshot.repo}; the existing roster was kept.`,
        );
      const rows: unknown = await response.json();
      if (!Array.isArray(rows))
        throw new ConvexError(
          "GitHub returned an invalid collaborator list; the existing roster was kept.",
        );
      for (const value of rows) {
        if (!value || typeof value !== "object")
          throw new ConvexError("GitHub returned an invalid collaborator entry");
        const row = value as Record<string, unknown>;
        if (row.type === "Bot") continue;
        if (
          row.type !== "User" ||
          typeof row.id !== "number" ||
          !Number.isSafeInteger(row.id) ||
          row.id <= 0 ||
          typeof row.login !== "string" ||
          !/^[a-z\d-]+$/i.test(row.login)
        )
          throw new ConvexError("GitHub returned an invalid collaborator identity");
        people.push({
          id: String(row.id),
          login: row.login,
          avatarUrl: typeof row.avatar_url === "string" ? row.avatar_url : "",
        });
      }
      if (people.length > 100 || (page === 2 && rows.length === 100))
        throw new ConvexError(
          "Automatic team sync supports up to 100 collaborators; no roster changes were made.",
        );
      if (rows.length < 100) break;
    }
    return await ctx.runMutation(internal.githubCollaborators.applySnapshot, {
      teamId,
      ...snapshot,
      people,
    });
  } catch (err) {
    const message =
      err instanceof ConvexError && typeof err.data === "string"
        ? err.data
        : "GitHub collaborator sync was unavailable. The existing roster was kept; try Sync now again.";
    await ctx.runMutation(internal.githubCollaborators.recordFailure, {
      teamId,
      version: snapshot.version,
      message,
    });
    throw new ConvexError(message);
  }
}

export const sync = action({
  args: { teamId: v.id("teams") },
  returns: resultValidator,
  handler: async (ctx, { teamId }): Promise<SyncResult> => {
    await ctx.runQuery(internal.githubCollaborators.assertPm, { teamId });
    return await performSync(ctx, teamId);
  },
});
export const syncTeam = internalAction({
  args: { teamId: v.id("teams") },
  returns: v.null(),
  handler: async (ctx, { teamId }) => {
    try {
      await performSync(ctx, teamId);
    } catch {
      /* getStatus exposes the recorded error; cron continues for other teams. */
    }
    return null;
  },
});

export const listEnabled = internalQuery({
  args: { paginationOpts: paginationOptsValidator },
  returns: v.object({
    teamIds: v.array(v.id("teams")),
    isDone: v.boolean(),
    continueCursor: v.string(),
  }),
  handler: async (ctx, { paginationOpts }) => {
    const result = await ctx.db
      .query("teams")
      .withIndex("by_github_collaborator_auto_sync", (q) =>
        q.eq("githubCollaboratorAutoSync", true),
      )
      .paginate(paginationOpts);
    return {
      teamIds: result.page.map((team) => team._id),
      isDone: result.isDone,
      continueCursor: result.continueCursor,
    };
  },
});
export const syncBatch = internalAction({
  args: { cursor: v.optional(v.string()) },
  returns: v.null(),
  handler: async (ctx, { cursor }) => {
    const batch: { teamIds: Id<"teams">[]; isDone: boolean; continueCursor: string } =
      await ctx.runQuery(internal.githubCollaborators.listEnabled, {
        paginationOpts: { numItems: 50, cursor: cursor ?? null },
      });
    for (let i = 0; i < batch.teamIds.length; i++)
      await ctx.scheduler.runAfter(i * 250, internal.githubCollaborators.syncTeam, {
        teamId: batch.teamIds[i]!,
      });
    if (!batch.isDone)
      await ctx.scheduler.runAfter(0, internal.githubCollaborators.syncBatch, {
        cursor: batch.continueCursor,
      });
    return null;
  },
});

// Called after sign-in from Home/Team. Identity is derived exclusively from
// Convex Auth's verified GitHub account record, not users.githubUsername.
export const claimMine = mutation({
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return 0;
    const account = await ctx.db
      .query("authAccounts")
      .withIndex("userIdAndProvider", (q) => q.eq("userId", userId).eq("provider", "github"))
      .unique();
    if (!account) return 0;
    const pending = await ctx.db
      .query("teamMembers")
      .withIndex("by_github_account_id", (q) => q.eq("githubAccountId", account.providerAccountId))
      .take(101);
    if (pending.length > 100)
      throw new ConvexError("Too many GitHub team memberships to link automatically");
    const user = await ctx.db.get(userId);
    let claimed = 0;
    for (const member of pending) {
      if (!member.githubManaged || member.status !== "pending") continue;
      const team = await ctx.db.get(member.teamId);
      if (
        !team ||
        team.githubCollaboratorAutoSync !== true ||
        team.githubRepoFullName !== member.githubSourceRepo ||
        !team.githubCollaboratorLastSyncedAt ||
        Date.now() - team.githubCollaboratorLastSyncedAt > 30 * 60 * 1000
      )
        continue;
      const roster = await ctx.db
        .query("teamMembers")
        .withIndex("by_team", (q) => q.eq("teamId", member.teamId))
        .take(101);
      if (roster.length > 100) continue;
      if (roster.some((other) => other.userId === userId && other.status === "active")) {
        await ctx.db.delete(member._id);
        continue;
      }
      await ctx.db.patch(member._id, {
        userId,
        email: user?.email ?? "",
        status: "active",
        joinedAt: Date.now(),
      });
      claimed++;
    }
    return claimed;
  },
});
