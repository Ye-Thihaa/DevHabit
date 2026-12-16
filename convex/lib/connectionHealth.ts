import { ConvexError } from "convex/values";
import { internal } from "../_generated/api";
import type { ActionCtx, MutationCtx } from "../_generated/server";
import type { Id } from "../_generated/dataModel";
import type { ConnectionError, ConnectionFacts, ConnectionProvider } from "../connections";

export function connectionError(error: unknown): ConnectionError {
  const message = String(
    error instanceof ConvexError ? error.data : error instanceof Error ? error.message : error,
  );
  if (/401|invalid.*(?:token|key)|bad credentials|expired.*(?:token|key)/i.test(message))
    return "credentials";
  if (/403|404|private|no public.*profile|not found/i.test(message)) return "access";
  if (/no github_token|add.*(?:username|token)|no.*username|set.*token/i.test(message))
    return "setup";
  if (/network|fetch|timeout|reach|connect|dns|econn/i.test(message)) return "network";
  return "provider";
}

export async function withConnectionHealth<T>(
  ctx: ActionCtx,
  userId: Id<"users">,
  provider: ConnectionProvider,
  work: () => Promise<T>,
  facts: (result: T) => ConnectionFacts,
  expected: { revision?: number; identity?: string } = {},
): Promise<T> {
  const startedAt = Date.now();
  const key: string | null = await ctx.runQuery(internal.connections.getConfiguration, {
    userId,
    provider,
    ...expected,
  });
  try {
    const result = await work();
    if (key) {
      try {
        await ctx.runMutation(internal.connections.record, {
          userId,
          provider,
          configurationKey: key,
          startedAt,
          outcome: "success",
          facts: facts(result),
        });
      } catch {
        /* Health feedback must not turn a completed data sync into a failure. */
      }
    }
    return result;
  } catch (error) {
    if (key) {
      try {
        await ctx.runMutation(internal.connections.record, {
          userId,
          provider,
          configurationKey: key,
          startedAt,
          outcome: "error",
          errorCode: connectionError(error),
        });
      } catch {
        /* Preserve the provider's original actionable error. */
      }
    }
    throw error;
  }
}

export async function configureConnection(
  ctx: MutationCtx,
  userId: Id<"users">,
  provider: ConnectionProvider,
  fields: {
    githubUsername?: string | undefined;
    wakatimeApiKey?: string | undefined;
    leetcodeUsername?: string | undefined;
  },
): Promise<void> {
  const user = await ctx.db.get(userId);
  if (!user) throw new ConvexError("User not found");
  await ctx.db.patch(userId, {
    ...fields,
    connectionRevisions: {
      ...user.connectionRevisions,
      [provider]: (user.connectionRevisions?.[provider] ?? 0) + 1,
    },
  });
}
