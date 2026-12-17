import { mutation, query } from "./_generated/server";
import { v, ConvexError } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import { configureConnection } from "./lib/connectionHealth";
import { validateOffset } from "./lib/localDay";

// The signed-in user's own profile, or null if not signed in. githubUsername
// is normally populated automatically on first GitHub sign-in (see
// convex/auth.ts); this just reads whatever is on the user record.
export const getCurrentUser = query({
  args: {},
  returns: v.union(
    v.null(),
    v.object({
      _id: v.id("users"),
      name: v.optional(v.string()),
      image: v.optional(v.string()),
      email: v.optional(v.string()),
      githubUsername: v.optional(v.string()),
      leetcodeUsername: v.optional(v.string()),
      timezoneOffsetMinutes: v.optional(v.number()),
      goals: v.optional(
        v.object({
          codingHours: v.optional(v.number()),
          sleepHours: v.optional(v.number()),
          commits: v.optional(v.number()),
        }),
      ),
      hasWakatime: v.boolean(),
      wakatimeLastFour: v.union(v.string(), v.null()),
    }),
  ),
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;
    const user = await ctx.db.get(userId);
    if (!user) return null;
    const {
      _id,
      name,
      image,
      email,
      githubUsername,
      leetcodeUsername,
      timezoneOffsetMinutes,
      goals,
      wakatimeApiKey,
    } = user;
    return {
      _id,
      name,
      image,
      email,
      githubUsername,
      leetcodeUsername,
      timezoneOffsetMinutes,
      goals,
      hasWakatime: Boolean(wakatimeApiKey),
      wakatimeLastFour: wakatimeApiKey?.length > 4 ? wakatimeApiKey.slice(-4) : null,
    };
  },
});

export const setGithubUsername = mutation({
  args: { githubUsername: v.string() },
  handler: async (ctx, { githubUsername }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Not signed in");
    }
    const trimmed = githubUsername.trim();
    if (!trimmed) {
      throw new ConvexError("GitHub username cannot be empty");
    }
    await configureConnection(ctx, userId, "github", { githubUsername: trimmed });
  },
});

export const setWakatimeApiKey = mutation({
  args: { wakatimeApiKey: v.string() },
  handler: async (ctx, { wakatimeApiKey }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Not signed in");
    }
    const trimmed = wakatimeApiKey.trim();
    if (!trimmed) {
      throw new ConvexError("WakaTime OAuth access token cannot be empty");
    }
    await configureConnection(ctx, userId, "wakatime", { wakatimeApiKey: trimmed });
  },
});

export const clearWakatimeApiKey = mutation({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Not signed in");
    }
    await configureConnection(ctx, userId, "wakatime", { wakatimeApiKey: undefined });
  },
});

// LeetCode usernames are public — unlike the WakaTime key there is nothing
// secret in it, so this stores and clears the same field WakaTime's
// setter/clear pair does but has no "mask it in the UI" concern.
export const setLeetcodeUsername = mutation({
  args: { leetcodeUsername: v.string() },
  handler: async (ctx, { leetcodeUsername }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Not signed in");
    }
    const trimmed = leetcodeUsername.trim();
    if (!trimmed) {
      throw new ConvexError("LeetCode username cannot be empty");
    }
    await configureConnection(ctx, userId, "leetcode", { leetcodeUsername: trimmed });
  },
});

export const clearLeetcodeUsername = mutation({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Not signed in");
    }
    await configureConnection(ctx, userId, "leetcode", { leetcodeUsername: undefined });
  },
});

// Bounds are generous on purpose — this is a personal target, not a
// validated measurement, and the app has no business telling someone their
// goal is wrong. They exist to catch a typo (700 hours of sleep) that would
// otherwise render as a broken-looking progress bar forever.
const GOAL_LIMITS = {
  codingHours: { min: 0, max: 24 },
  sleepHours: { min: 0, max: 24 },
  commits: { min: 0, max: 200 },
};

// Passing null for a field clears it, which is different from omitting the
// field — omitting leaves whatever was there alone.
export const setGoals = mutation({
  args: {
    codingHours: v.optional(v.union(v.number(), v.null())),
    sleepHours: v.optional(v.union(v.number(), v.null())),
    commits: v.optional(v.union(v.number(), v.null())),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Not signed in");
    }

    const user = await ctx.db.get(userId);
    const goals = { ...(user?.goals ?? {}) };

    for (const [key, limits] of Object.entries(GOAL_LIMITS)) {
      const value = args[key];
      if (value === undefined) continue;
      if (value === null) {
        delete goals[key];
        continue;
      }
      if (!Number.isFinite(value) || value < limits.min || value > limits.max) {
        throw new ConvexError(`${key} goal must be between ${limits.min} and ${limits.max}`);
      }
      goals[key] = value;
    }

    // An all-empty object would read as "goals are configured" downstream,
    // so it collapses back to undefined instead.
    await ctx.db.patch(userId, {
      goals: Object.keys(goals).length > 0 ? goals : undefined,
    });
  },
});

// Records the browser's UTC offset so commit timestamps can be bucketed by the
// developer's own clock rather than UTC. Called automatically on the dashboard;
// see the note on users.timezoneOffsetMinutes in schema.js for the sign
// convention.
export const setTimezoneOffset = mutation({
  args: { timezoneOffsetMinutes: v.number() },
  handler: async (ctx, { timezoneOffsetMinutes }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Not signed in");
    }
    validateOffset(timezoneOffsetMinutes);
    await ctx.db.patch(userId, { timezoneOffsetMinutes });
  },
});
