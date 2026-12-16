import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError, v } from "convex/values";
import { query } from "./_generated/server";
import type { Id } from "./_generated/dataModel";

const nullableNumber = v.union(v.number(), v.null());
const day = v.object({
  date: v.string(),
  commits: nullableNumber,
  pullRequestsOpened: nullableNumber,
  reviews: nullableNumber,
  observedMembers: v.number(),
});
const week = v.object({
  days: v.array(day),
  observedRecords: v.number(),
  seededRecords: v.number(),
  migratedRecords: v.number(),
  membersWithData: v.number(),
});

function shiftDate(date: string, offset: number): string {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + offset);
  return value.toISOString().slice(0, 10);
}

// A measured-only read model. Never reads personal logs, health signals or credentials.
// Team totals retain the existing PM-only authorization boundary in teams.js.
export const getWeeklyActivity = query({
  args: { endDate: v.string(), teamId: v.optional(v.id("teams")) },
  returns: v.object({
    scope: v.union(v.literal("personal"), v.literal("team")),
    name: v.string(),
    repoFullName: v.union(v.string(), v.null()),
    startDate: v.string(),
    endDate: v.string(),
    memberCount: v.number(),
    latestFetchedAt: nullableNumber,
    current: week,
    previous: week,
  }),
  handler: async (ctx, { endDate, teamId }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new ConvexError("Not signed in");
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(endDate) ||
      !Number.isFinite(Date.parse(`${endDate}T00:00:00Z`)) ||
      new Date(`${endDate}T00:00:00Z`).toISOString().slice(0, 10) !== endDate
    ) {
      throw new ConvexError("Choose a valid end date");
    }

    let userIds: Id<"users">[] = [userId];
    let name = "Your activity";
    let repoFullName: string | null = null;
    if (teamId) {
      // Bounded roster read; do not silently display partial team totals.
      const roster = await ctx.db
        .query("teamMembers")
        .withIndex("by_team", (q) => q.eq("teamId", teamId))
        .take(101);
      const membership = roster.find(
        (member) => member.userId === userId && member.status === "active",
      );
      if (membership?.role !== "pm")
        throw new ConvexError("Only the project manager can view the team brief");
      if (roster.length > 100)
        throw new ConvexError("This brief supports teams with up to 100 roster entries");
      const team = await ctx.db.get(teamId);
      if (!team) throw new ConvexError("Team not found");
      name = team.name;
      repoFullName = team.githubRepoFullName ?? null;
      userIds = [
        ...new Set(
          roster.flatMap((member) =>
            member.status === "active" && member.userId ? [member.userId] : [],
          ),
        ),
      ];
    }

    const startDate = shiftDate(endDate, -6);
    const previousStart = shiftDate(endDate, -13);
    const records = await Promise.all(
      userIds.map(async (id) => {
        const rows = await ctx.db
          .query("githubDaily")
          .withIndex("by_user_and_date", (q) =>
            q.eq("userId", id).gte("date", previousStart).lte("date", endDate),
          )
          .take(15);
        // The writer maintains one row per user/day. Guard against duplicates
        // rather than double-counting or reporting a silently truncated window.
        if (rows.length > 14 || new Set(rows.map((row) => row.date)).size !== rows.length)
          throw new ConvexError(
            "Duplicate GitHub days found. Re-sync GitHub before reading the brief.",
          );
        return rows;
      }),
    );
    const allRows = records.flat();
    const summarize = (from: string) => {
      const until = shiftDate(from, 6);
      const rows = allRows.filter((row) => row.date >= from && row.date <= until);
      // Migrated counts were originally self-reported; exclude them from
      // measured totals. Seeded rows remain visible with explicit disclosure.
      const usable = rows.filter((row) => row.detailLevel !== "migrated");
      return {
        days: Array.from({ length: 7 }, (_, index) => {
          const date = shiftDate(from, index);
          const daily = usable.filter((row) => row.date === date);
          const sum = (key: "commits" | "pullRequestsOpened" | "reviews") =>
            daily.length ? daily.reduce((total, row) => total + row[key], 0) : null;
          return {
            date,
            commits: sum("commits"),
            pullRequestsOpened: sum("pullRequestsOpened"),
            reviews: sum("reviews"),
            observedMembers: daily.length,
          };
        }),
        observedRecords: usable.length,
        seededRecords: usable.filter((row) => row.isSeeded === true).length,
        migratedRecords: rows.length - usable.length,
        membersWithData: new Set(usable.map((row) => row.userId)).size,
      };
    };
    return {
      scope: teamId ? ("team" as const) : ("personal" as const),
      name,
      repoFullName,
      startDate,
      endDate,
      memberCount: userIds.length,
      latestFetchedAt: allRows.length ? Math.max(...allRows.map((row) => row.fetchedAt)) : null,
      current: summarize(startDate),
      previous: summarize(previousStart),
    };
  },
});
