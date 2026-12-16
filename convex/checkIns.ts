import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError, v, type Infer } from "convex/values";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";

async function requireMember(ctx: QueryCtx | MutationCtx, teamId: Id<"teams">) {
  const userId = await getAuthUserId(ctx);
  if (!userId) throw new ConvexError("Not signed in");
  const team = await ctx.db.get(teamId);
  if (!team) throw new ConvexError("Team not found");
  const roster = await ctx.db
    .query("teamMembers")
    .withIndex("by_team", (q) => q.eq("teamId", teamId))
    .take(101);
  if (!roster.some((member) => member.userId === userId && member.status === "active"))
    throw new ConvexError("You are not an active member of this team");
  if (roster.length > 100)
    throw new ConvexError("Check-ins support up to 100 roster entries per team");
  const activeIds = new Set(
    roster.flatMap((member) =>
      member.status === "active" && member.userId ? [member.userId] : [],
    ),
  );
  return { userId, team, activeIds };
}

function cleanText(value: string): string {
  // Plain text only. React renders these values as text, never as HTML.
  const text = [...value]
    .filter((character) => {
      const code = character.charCodeAt(0);
      return code >= 32 || character === "\n" || character === "\t";
    })
    .join("")
    .trim();
  if (text.length > 280) throw new ConvexError("Keep each answer to 280 characters or fewer");
  return text;
}

export const save = mutation({
  args: {
    teamId: v.id("teams"),
    workingOn: v.string(),
    blockedBy: v.string(),
    needHelp: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, { teamId, ...answers }) => {
    const { userId } = await requireMember(ctx, teamId);
    const fields = {
      workingOn: cleanText(answers.workingOn),
      blockedBy: cleanText(answers.blockedBy),
      needHelp: cleanText(answers.needHelp),
      updatedAt: Date.now(),
    };
    if (!fields.workingOn && !fields.blockedBy && !fields.needHelp)
      throw new ConvexError("Fill in at least one answer, or remove your existing check-in");
    const existing = await ctx.db
      .query("teamCheckIns")
      .withIndex("by_team_and_user", (q) => q.eq("teamId", teamId).eq("userId", userId))
      .unique();
    if (existing) await ctx.db.patch(existing._id, fields);
    else await ctx.db.insert("teamCheckIns", { teamId, userId, ...fields });
    return null;
  },
});

export const removeMine = mutation({
  args: { teamId: v.id("teams") },
  returns: v.null(),
  handler: async (ctx, { teamId }) => {
    const { userId } = await requireMember(ctx, teamId);
    const existing = await ctx.db
      .query("teamCheckIns")
      .withIndex("by_team_and_user", (q) => q.eq("teamId", teamId).eq("userId", userId))
      .unique();
    if (existing) await ctx.db.delete(existing._id);
    return null;
  },
});

const updatesValidator = v.object({
  teamName: v.string(),
  memberCount: v.number(),
  entries: v.array(
    v.object({
      userId: v.id("users"),
      name: v.string(),
      image: v.union(v.string(), v.null()),
      workingOn: v.string(),
      blockedBy: v.string(),
      needHelp: v.string(),
      updatedAt: v.number(),
      isOwn: v.boolean(),
    }),
  ),
});
export type SharedTeamUpdates = Infer<typeof updatesValidator>;

export const getTeamUpdates = query({
  args: { teamId: v.id("teams") },
  returns: updatesValidator,
  handler: async (ctx, { teamId }): Promise<SharedTeamUpdates> => {
    const { userId, team, activeIds } = await requireMember(ctx, teamId);
    const rows = await ctx.db
      .query("teamCheckIns")
      .withIndex("by_team_and_user", (q) => q.eq("teamId", teamId))
      .take(101);
    if (rows.length > 100) throw new ConvexError("Too many check-ins to display safely");
    const entries = await Promise.all(
      rows
        .filter((row) => activeIds.has(row.userId))
        .map(async (row) => {
          const user = await ctx.db.get(row.userId);
          return {
            userId: row.userId,
            name: user?.name || user?.githubUsername || "Teammate",
            image: user?.image ?? null,
            workingOn: row.workingOn,
            blockedBy: row.blockedBy,
            needHelp: row.needHelp,
            updatedAt: row.updatedAt,
            isOwn: row.userId === userId,
          };
        }),
    );
    entries.sort((a, b) => b.updatedAt - a.updatedAt || a.userId.localeCompare(b.userId));
    return { teamName: team.name, memberCount: activeIds.size, entries };
  },
});
