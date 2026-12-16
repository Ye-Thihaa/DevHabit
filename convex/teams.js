import { action, internalMutation, internalQuery, mutation, query } from "./_generated/server";
import { v, ConvexError } from "convex/values";
import { api, internal } from "./_generated/api";
import { getAuthUserId } from "@convex-dev/auth/server";
import { shiftDateString } from "./lib/stats.js";
import { buildDataset } from "./analytics.js";
import { computeBurnoutRisk } from "./burnout.js";
import { sendEmail } from "./lib/email.js";
import { normalizeGithubRepo } from "./lib/githubRepo";

// The collaboration overlay. A team is a view *on top of* existing per-user
// data — nothing here changes how dailyLogs/githubDaily/wakatimeDaily are
// written. The one rule that matters more than any other in this file:
//
//   A PM sees measured data and derived *levels* only. Never a self-reported
//   field, never a raw burnout score or its component breakdown.
//
// That boundary is enforced in getTeamOverview itself, not left to the
// frontend to hide fields it was handed.

const TEAM_OVERVIEW_WINDOW_DAYS = 7;

function requireGithubToken() {
  const token = process.env.GITHUB_TOKEN;
  if (!token) {
    throw new ConvexError(
      "No GITHUB_TOKEN set on this deployment. Create a GitHub personal access token " +
        "with 'repo' scope (repo creation/collaborator invites need more than " +
        "'public_repo') and run: npx convex env set GITHUB_TOKEN <token>",
    );
  }
  return token;
}

function randomToken() {
  // Not a security-sensitive secret beyond "guess this 32-char string" —
  // same bar as a typical email-invite link.
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

async function requireUserId(ctx) {
  const userId = await getAuthUserId(ctx);
  if (!userId) throw new ConvexError("Not signed in");
  return userId;
}

async function requireTeamMembership(ctx, teamId, userId) {
  const membership = await ctx.db
    .query("teamMembers")
    .withIndex("by_team", (q) => q.eq("teamId", teamId))
    .filter((q) => q.eq(q.field("userId"), userId))
    .unique();
  if (!membership || membership.status !== "active") {
    throw new ConvexError("You are not a member of this team");
  }
  return membership;
}

async function requireTeamPm(ctx, teamId) {
  const userId = await requireUserId(ctx);
  const membership = await requireTeamMembership(ctx, teamId, userId);
  if (membership.role !== "pm") {
    throw new ConvexError("Only the project manager can do this");
  }
  return { userId, membership };
}

// --- team lifecycle ---------------------------------------------------

export const createTeam = mutation({
  args: { name: v.string() },
  handler: async (ctx, { name }) => {
    const userId = await requireUserId(ctx);
    const trimmed = name.trim();
    if (!trimmed) throw new ConvexError("Team name cannot be empty");

    const teamId = await ctx.db.insert("teams", {
      name: trimmed,
      ownerId: userId,
      createdAt: Date.now(),
    });

    const user = await ctx.db.get(userId);
    await ctx.db.insert("teamMembers", {
      teamId,
      email: user?.email ?? "",
      userId,
      role: "pm",
      status: "active",
      invitedAt: Date.now(),
      joinedAt: Date.now(),
    });

    return { teamId };
  },
});

// PM-only, and irreversible — removes every teamMembers row (active and
// pending invites alike) along with the team itself. Doesn't touch any
// member's actual data (dailyLogs/githubDaily/etc.) since a team is purely
// an overlay on top of it, never the source of it.
export const deleteTeam = mutation({
  args: { teamId: v.id("teams") },
  handler: async (ctx, { teamId }) => {
    await requireTeamPm(ctx, teamId);

    const members = await ctx.db
      .query("teamMembers")
      .withIndex("by_team", (q) => q.eq("teamId", teamId))
      .collect();
    for (const member of members) {
      await ctx.db.delete(member._id);
    }

    // Shared check-ins belong to this team overlay, not to private habit data.
    for await (const checkIn of ctx.db
      .query("teamCheckIns")
      .withIndex("by_team_and_user", (q) => q.eq("teamId", teamId))) {
      await ctx.db.delete(checkIn._id);
    }

    await ctx.db.delete(teamId);
    return { deletedMembers: members.length };
  },
});

export const getMyTeams = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return [];

    const memberships = await ctx.db
      .query("teamMembers")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .filter((q) => q.eq(q.field("status"), "active"))
      .collect();

    const teams = await Promise.all(memberships.map((m) => ctx.db.get(m.teamId)));
    return teams.flatMap((team, i) =>
      team
        ? [
            {
              teamId: team._id,
              name: team.name,
              role: memberships[i].role,
              githubRepoFullName: team.githubRepoFullName ?? null,
            },
          ]
        : [],
    );
  },
});

export const getTeamRoster = query({
  args: { teamId: v.id("teams") },
  handler: async (ctx, { teamId }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;
    await requireTeamMembership(ctx, teamId, userId);

    const members = await ctx.db
      .query("teamMembers")
      .withIndex("by_team", (q) => q.eq("teamId", teamId))
      .collect();

    return members.map((m) => ({
      memberId: m._id,
      email: m.email,
      githubLogin: m.githubLogin ?? null,
      githubAvatarUrl: m.githubAvatarUrl ?? null,
      source: m.githubManaged ? "github" : "manual",
      role: m.role,
      status: m.status,
      invitedAt: m.invitedAt,
      joinedAt: m.joinedAt ?? null,
    }));
  },
});

// --- invites ------------------------------------------------------------

// Two-step by design: this mutation does the transactional part (row +
// token) and returns the token; the frontend then calls sendInviteEmail
// (an action) with its own origin to build the link, since the backend has
// no reliable notion of the deployed frontend's URL.
export const inviteMember = mutation({
  args: { teamId: v.id("teams"), email: v.string() },
  handler: async (ctx, { teamId, email }) => {
    await requireTeamPm(ctx, teamId);

    const trimmed = email.trim().toLowerCase();
    if (!trimmed.includes("@")) throw new ConvexError("Enter a valid email address");

    const existing = await ctx.db
      .query("teamMembers")
      .withIndex("by_team", (q) => q.eq("teamId", teamId))
      .filter((q) => q.eq(q.field("email"), trimmed))
      .unique();
    if (existing) {
      throw new ConvexError(
        existing.status === "active"
          ? "This person is already on the team"
          : "An invite is already pending for this email",
      );
    }

    const inviteToken = randomToken();
    await ctx.db.insert("teamMembers", {
      teamId,
      email: trimmed,
      role: "member",
      status: "pending",
      inviteToken,
      invitedAt: Date.now(),
    });

    return { inviteToken };
  },
});

export const sendInviteEmail = action({
  args: { teamId: v.id("teams"), inviteToken: v.string(), joinUrl: v.string() },
  handler: async (ctx, { teamId, inviteToken, joinUrl }) => {
    await ctx.runQuery(internal.teams.assertIsPm, { teamId });
    const member = await ctx.runQuery(internal.teams.getMemberByToken, { inviteToken });
    if (!member || member.teamId !== teamId) {
      throw new ConvexError("Invite not found");
    }
    const team = await ctx.runQuery(internal.teams.getTeamById, { teamId });

    const result = await sendEmail({
      to: member.email,
      subject: `You're invited to join ${team.name} on DevHabit`,
      html:
        `<p>You've been invited to join <b>${team.name}</b> on DevHabit.</p>` +
        `<p><a href="${joinUrl}">Click here to accept the invite</a></p>` +
        `<p>If the link doesn't work, use this code: <code>${inviteToken}</code></p>`,
    });

    // Dev-mode fallback: no RESEND_API_KEY configured yet — hand the link
    // back directly instead of pretending an email went out (same spirit as
    // weeklySummary.js's mock summary when no AI key is set).
    return { ...result, joinUrl };
  },
});

export const acceptInvite = mutation({
  args: { inviteToken: v.string() },
  handler: async (ctx, { inviteToken }) => {
    const userId = await requireUserId(ctx);

    const member = await ctx.db
      .query("teamMembers")
      .withIndex("by_invite_token", (q) => q.eq("inviteToken", inviteToken))
      .unique();
    if (!member || member.status !== "pending") {
      throw new ConvexError("This invite is invalid or has already been used");
    }

    // An automatic GitHub import may already have linked this account.
    // Accepting an older manual invitation must not create two memberships.
    const roster = await ctx.db
      .query("teamMembers")
      .withIndex("by_team", (q) => q.eq("teamId", member.teamId))
      .take(101);
    const existing = roster.find((row) => row.userId === userId && row.status === "active");
    if (existing) {
      if (existing.githubManaged)
        await ctx.db.patch(existing._id, { githubManaged: undefined, githubSourceRepo: undefined });
      await ctx.db.delete(member._id);
      return { teamId: member.teamId };
    }

    await ctx.db.patch(member._id, {
      userId,
      status: "active",
      joinedAt: Date.now(),
      inviteToken: undefined,
    });

    return { teamId: member.teamId };
  },
});

// --- internal reads used by actions -------------------------------------

export const getMemberByToken = internalQuery({
  args: { inviteToken: v.string() },
  handler: async (ctx, { inviteToken }) => {
    return await ctx.db
      .query("teamMembers")
      .withIndex("by_invite_token", (q) => q.eq("inviteToken", inviteToken))
      .unique();
  },
});

export const getTeamById = internalQuery({
  args: { teamId: v.id("teams") },
  handler: async (ctx, { teamId }) => await ctx.db.get(teamId),
});

// --- GitHub repo ----------------------------------------------------------

export const linkGithubRepo = action({
  args: { teamId: v.id("teams"), ownerRepo: v.string() },
  returns: v.object({ fullName: v.string() }),
  handler: async (ctx, { teamId, ownerRepo }) => {
    await ctx.runQuery(internal.teams.assertIsPm, { teamId });
    const fullName = normalizeGithubRepo(ownerRepo);
    if (!fullName)
      throw new ConvexError(
        "Enter owner/repo or a GitHub repository URL, for example Ye-Thihaa/DevHabit or https://github.com/Ye-Thihaa/DevHabit.git.",
      );
    const token = requireGithubToken();

    const response = await fetch(`https://api.github.com/repos/${fullName}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json" },
    });
    if (!response.ok) {
      if (response.status === 401)
        throw new ConvexError(
          "GitHub rejected this deployment's GITHUB_TOKEN (HTTP 401). Replace the invalid or expired token in Convex, then try again.",
        );
      throw new ConvexError(
        `Could not find or access "${fullName}" on GitHub (HTTP ${response.status}). ` +
          "Check the owner/repo spelling and that the deployment's GITHUB_TOKEN can see it.",
      );
    }

    await ctx.runMutation(internal.teams.setTeamRepo, { teamId, fullName });
    return { fullName };
  },
});

export const createGithubRepo = action({
  args: { teamId: v.id("teams"), name: v.string(), isPrivate: v.optional(v.boolean()) },
  handler: async (ctx, { teamId, name, isPrivate = true }) => {
    await ctx.runQuery(internal.teams.assertIsPm, { teamId });
    const token = requireGithubToken();

    const response = await fetch("https://api.github.com/user/repos", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ name: name.trim(), private: isPrivate }),
    });
    if (!response.ok) {
      const text = await response.text();
      throw new ConvexError(
        `GitHub repo creation failed (HTTP ${response.status}): ${text.slice(0, 300)}`,
      );
    }
    const repo = await response.json();

    await ctx.runMutation(internal.teams.setTeamRepo, { teamId, fullName: repo.full_name });
    return { fullName: repo.full_name };
  },
});

// Actions run in a separate runtime with no direct db access, but the
// caller's identity *does* propagate through ctx.runQuery/ctx.runMutation —
// so this internalQuery can do the real PM check on the action's behalf.
export const assertIsPm = internalQuery({
  args: { teamId: v.id("teams") },
  handler: async (ctx, { teamId }) => {
    await requireTeamPm(ctx, teamId);
    return null;
  },
});

export const setTeamRepo = internalMutation({
  args: { teamId: v.id("teams"), fullName: v.string() },
  handler: async (ctx, { teamId, fullName }) => {
    const team = await ctx.db.get(teamId);
    if (!team) throw new ConvexError("Team not found");
    if (team.githubRepoFullName !== fullName) {
      for await (const member of ctx.db
        .query("teamMembers")
        .withIndex("by_team", (q) => q.eq("teamId", teamId))) {
        if (member.githubManaged && member.role !== "pm") await ctx.db.delete(member._id);
      }
    }
    const enabled = team.githubCollaboratorAutoSync !== false;
    await ctx.db.patch(teamId, {
      githubRepoFullName: fullName,
      githubCollaboratorAutoSync: enabled,
      githubCollaboratorSyncVersion: (team.githubCollaboratorSyncVersion ?? 0) + 1,
      githubCollaboratorLastSyncedAt: undefined,
      githubCollaboratorSyncError: undefined,
    });
    if (enabled) await ctx.scheduler.runAfter(0, internal.githubCollaborators.syncTeam, { teamId });
  },
});

// --- PM overview ----------------------------------------------------------

// WakaTime tracks time per-project (the local working-directory name, not
// the GitHub full name), so once a team has a linked repo this can scope
// coding hours to just that project instead of the member's total across
// everything they work on. Matched case-insensitively against the repo's
// short name ("owner/repo" -> "repo") since that's normally also the
// folder/project name WakaTime reports.
//
// There is no equivalent for commits: convex/github.js writes one
// account-wide commit count per day, not broken down per repo, so
// `commits` below stays a total across all of the member's repos. Scoping
// that too would need a new per-repo-per-day table, not just a filter.
async function repoScopedCodingSeconds(ctx, userId, startDate, endDate, repoShortName) {
  const rows = await ctx.db
    .query("wakatimeDaily")
    .withIndex("by_user_and_date", (q) =>
      q.eq("userId", userId).gte("date", startDate).lte("date", endDate),
    )
    .collect();

  const target = repoShortName.toLowerCase();
  let seconds = 0;
  for (const row of rows) {
    for (const project of row.projects ?? []) {
      if (project.name.toLowerCase() === target) seconds += project.seconds;
    }
  }
  return seconds;
}

// Everything a PM is allowed to see about a member, and nothing else. This
// is the privacy boundary from the plan, enforced by simply never selecting
// the fields it must not return — burnoutRisk's score/components are
// computed and then discarded here, not filtered client-side.
export const getTeamOverview = query({
  args: { teamId: v.id("teams") },
  handler: async (ctx, { teamId }) => {
    await requireTeamPm(ctx, teamId);
    const team = await ctx.db.get(teamId);
    const repoShortName = team?.githubRepoFullName?.split("/").pop() ?? null;

    const members = await ctx.db
      .query("teamMembers")
      .withIndex("by_team", (q) => q.eq("teamId", teamId))
      .filter((q) => q.eq(q.field("status"), "active"))
      .collect();

    const endDate = new Date().toISOString().slice(0, 10);
    const startDate = shiftDateString(endDate, -(TEAM_OVERVIEW_WINDOW_DAYS - 1));

    const rows = await Promise.all(
      members.map(async (member) => {
        const [dataset, burnout, repoCodingSeconds] = await Promise.all([
          buildDataset(ctx, member.userId, startDate, endDate, { includeSeeded: true }),
          computeBurnoutRisk(ctx, member.userId),
          repoShortName
            ? repoScopedCodingSeconds(ctx, member.userId, startDate, endDate, repoShortName)
            : null,
        ]);

        const sum = (key) =>
          dataset.reduce((acc, r) => (typeof r[key] === "number" ? acc + r[key] : acc), 0);

        return {
          email: member.email,
          githubLogin: member.githubLogin ?? null,
          commits: sum("commits"),
          // Only scoped to the linked repo's WakaTime project when one is
          // linked and that project name was actually seen — otherwise this
          // is the member's total across everything they work on.
          codingHours: repoShortName ? repoCodingSeconds / 3600 : sum("codingHours"),
          codingHoursScope: repoShortName ? "repo" : "all",
          reviews: sum("reviews"),
          daysActive: dataset.filter((r) => r.hasGithub || r.hasSelfReported).length,
          // level only — burnout's score/components never leave this query.
          burnoutLevel: burnout.level,
        };
      }),
    );

    return {
      windowDays: TEAM_OVERVIEW_WINDOW_DAYS,
      startDate,
      endDate,
      repoShortName,
      members: rows,
    };
  },
});
