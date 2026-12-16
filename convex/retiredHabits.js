import { v } from "convex/values";
import { internalAction, internalMutation } from "./_generated/server";
import { internal } from "./_generated/api";
import { computeBurnoutRisk } from "./burnout.js";

// One-time, administrator-only cleanup. These names exist only to remove
// legacy values; the application no longer accepts or analyzes them.
const retiredKeys = [
  "coffeeIntake",
  "aiToolUsageMinutes",
  "taskDifficulty",
  "experienceLevel",
  "programmingScore",
];

const progress = v.object({
  cursor: v.string(),
  done: v.boolean(),
  scanned: v.number(),
  changed: v.number(),
});

export const removeFieldsBatch = internalMutation({
  args: { cursor: v.union(v.string(), v.null()) },
  returns: progress,
  handler: async (ctx, { cursor }) => {
    const page = await ctx.db.query("dailyLogs").paginate({ cursor, numItems: 100 });
    let changed = 0;
    for (const row of page.page) {
      if (!retiredKeys.some((key) => Object.hasOwn(row, key))) continue;
      const {
        _id,
        _creationTime,
        coffeeIntake,
        aiToolUsageMinutes,
        taskDifficulty,
        experienceLevel,
        programmingScore,
        ...retained
      } = row;
      await ctx.db.replace(_id, retained);
      changed++;
    }
    return {
      cursor: page.continueCursor,
      done: page.isDone,
      scanned: page.page.length,
      changed,
    };
  },
});

// Historical scores included retired inputs. Recompute them at their original
// dates with the remaining four signals rather than keeping stale scores.
export const refreshHistoryBatch = internalMutation({
  args: { cursor: v.union(v.string(), v.null()) },
  returns: progress,
  handler: async (ctx, { cursor }) => {
    const page = await ctx.db.query("burnoutHistory").paginate({ cursor, numItems: 10 });
    for (const row of page.page) {
      const risk = await computeBurnoutRisk(ctx, row.userId, row.date);
      if (risk.score === null || risk.level === null) {
        // Without enough source data a historical score cannot be verified.
        await ctx.db.delete(row._id);
      } else {
        await ctx.db.patch(row._id, {
          score: risk.score,
          level: risk.level,
          sampleSize: risk.sampleSize,
          ranAt: Date.now(),
        });
      }
    }
    return {
      cursor: page.continueCursor,
      done: page.isDone,
      scanned: page.page.length,
      changed: page.page.length,
    };
  },
});

export const run = internalAction({
  args: { refreshHistory: v.optional(v.boolean()) },
  returns: v.object({
    logsScanned: v.number(),
    logsCleaned: v.number(),
    historyRefreshed: v.number(),
  }),
  handler: async (ctx, { refreshHistory = true }) => {
    let cursor = null;
    let logsScanned = 0;
    let logsCleaned = 0;
    let historyRefreshed = 0;
    while (true) {
      const batch = await ctx.runMutation(internal.retiredHabits.removeFieldsBatch, {
        cursor,
      });
      logsScanned += batch.scanned;
      logsCleaned += batch.changed;
      if (batch.done) break;
      cursor = batch.cursor;
    }
    cursor = null;
    while (refreshHistory) {
      const batch = await ctx.runMutation(internal.retiredHabits.refreshHistoryBatch, { cursor });
      historyRefreshed += batch.changed;
      if (batch.done) break;
      cursor = batch.cursor;
    }
    return { logsScanned, logsCleaned, historyRefreshed };
  },
});
