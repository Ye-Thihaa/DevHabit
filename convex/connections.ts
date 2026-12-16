import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError, v, type Infer } from "convex/values";
import { internalMutation, internalQuery, query } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
const providerValidator = v.union(
  v.literal("github"),
  v.literal("wakatime"),
  v.literal("leetcode"),
);
export type ConnectionProvider = Infer<typeof providerValidator>;
const errorValidator = v.union(
  v.literal("credentials"),
  v.literal("access"),
  v.literal("network"),
  v.literal("setup"),
  v.literal("provider"),
);
export type ConnectionError = Infer<typeof errorValidator>;
const factsValidator = v.object({
  startDate: v.string(),
  endDate: v.string(),
  records: v.number(),
  activity: v.union(v.number(), v.null()),
  unit: v.union(v.literal("contributions"), v.literal("seconds"), v.literal("problems")),
  partial: v.optional(v.boolean()),
});
export type ConnectionFacts = Infer<typeof factsValidator>;

function configuration(user: Doc<"users"> | null, provider: ConnectionProvider): string | null {
  if (!user) return null;
  const value =
    provider === "wakatime"
      ? user.wakatimeApiKey
      : provider === "github"
        ? user.githubUsername
        : user.leetcodeUsername;
  if (!value) return null;
  // Credentials never appear in the health document or its client response.
  return `${provider}:${user.connectionRevisions?.[provider] ?? 0}:${provider === "wakatime" ? "saved" : value.toLowerCase()}`;
}

export const getConfiguration = internalQuery({
  args: {
    userId: v.id("users"),
    provider: providerValidator,
    revision: v.optional(v.number()),
    identity: v.optional(v.string()),
  },
  returns: v.union(v.string(), v.null()),
  handler: async (ctx, { userId, provider, revision, identity }) => {
    const user = await ctx.db.get(userId);
    if (revision !== undefined && (user?.connectionRevisions?.[provider] ?? 0) !== revision)
      return null;
    const currentIdentity =
      provider === "github"
        ? user?.githubUsername
        : provider === "leetcode"
          ? user?.leetcodeUsername
          : null;
    if (identity !== undefined && currentIdentity?.toLowerCase() !== identity.toLowerCase())
      return null;
    return configuration(user, provider);
  },
});

export const record = internalMutation({
  args: {
    userId: v.id("users"),
    provider: providerValidator,
    configurationKey: v.string(),
    startedAt: v.number(),
    outcome: v.union(v.literal("success"), v.literal("error")),
    errorCode: v.optional(errorValidator),
    facts: v.optional(factsValidator),
  },
  returns: v.null(),
  handler: async (
    ctx,
    { userId, provider, configurationKey, startedAt, outcome, errorCode, facts },
  ) => {
    if (configuration(await ctx.db.get(userId), provider) !== configurationKey) return null;
    const previous = await ctx.db
      .query("connectionHealth")
      .withIndex("by_user_and_provider", (q) => q.eq("userId", userId).eq("provider", provider))
      .unique();
    if (previous?.configurationKey === configurationKey && previous.startedAt > startedAt)
      return null;
    const same = previous?.configurationKey === configurationKey;
    const values = {
      configurationKey,
      startedAt,
      checkedAt: Date.now(),
      outcome,
      errorCode: outcome === "error" ? (errorCode ?? "provider") : undefined,
      lastSuccessAt: outcome === "success" ? Date.now() : same ? previous.lastSuccessAt : undefined,
      startDate: facts?.startDate ?? (same ? previous.startDate : undefined),
      endDate: facts?.endDate ?? (same ? previous.endDate : undefined),
      records: facts?.records ?? (same ? previous.records : undefined),
      activity: facts ? (facts.activity ?? undefined) : same ? previous.activity : undefined,
      unit: facts?.unit ?? (same ? previous.unit : undefined),
      partial: facts?.partial ?? (facts ? false : same ? previous.partial : undefined),
    };
    if (previous) await ctx.db.patch(previous._id, values);
    else await ctx.db.insert("connectionHealth", { userId, provider, ...values });
    return null;
  },
});

const healthValidator = v.object({
  provider: providerValidator,
  configured: v.boolean(),
  outcome: v.union(v.literal("success"), v.literal("error"), v.null()),
  checkedAt: v.union(v.number(), v.null()),
  lastSuccessAt: v.union(v.number(), v.null()),
  errorCode: v.union(errorValidator, v.null()),
  facts: v.union(factsValidator, v.null()),
});
export type ConnectionHealth = Infer<typeof healthValidator>;
export const getHealth = query({
  args: { provider: providerValidator },
  returns: healthValidator,
  handler: async (ctx, { provider }): Promise<ConnectionHealth> => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new ConvexError("Not signed in");
    const key = configuration(await ctx.db.get(userId), provider);
    const row = await ctx.db
      .query("connectionHealth")
      .withIndex("by_user_and_provider", (q) => q.eq("userId", userId).eq("provider", provider))
      .unique();
    const current = key && row?.configurationKey === key ? row : null;
    return {
      provider,
      configured: Boolean(key),
      outcome: current?.outcome ?? null,
      checkedAt: current?.checkedAt ?? null,
      lastSuccessAt: current?.lastSuccessAt ?? null,
      errorCode: current?.errorCode ?? null,
      facts:
        current?.startDate && current.endDate && current.records !== undefined && current.unit
          ? {
              startDate: current.startDate,
              endDate: current.endDate,
              records: current.records,
              activity: current.activity ?? null,
              unit: current.unit,
              partial: current.partial ?? false,
            }
          : null,
    };
  },
});
