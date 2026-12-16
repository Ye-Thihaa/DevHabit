import { convexTest } from "convex-test";
import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { describe, expect, test } from "vitest";
import { api, internal } from "./_generated/api";
import schema from "./schema";
import { ALL_FIELDS } from "./lib/fields.js";
import { shiftDateString } from "./lib/stats.js";

const retired = {
  coffeeIntake: 9,
  aiToolUsageMinutes: 120,
  taskDifficulty: 5,
  experienceLevel: 4,
  programmingScore: 7,
};
const remaining = { sleepHours: 7 };
const today = new Date().toISOString().slice(0, 10);

// Reproduces the temporary optional schema used before removing stored values.
const compatibilitySchema = defineSchema({
  ...schema.tables,
  dailyLogs: defineTable({
    ...schema.tables.dailyLogs.validator.fields,
    ...Object.fromEntries(Object.keys(retired).map((key) => [key, v.optional(v.number())])),
  })
    .index("by_user", ["userId"])
    .index("by_user_and_date", ["userId", "date"]),
});

describe("retired daily habits", () => {
  test("new logs and edits accept only the retained inputs, preserving optional measured fallbacks", async () => {
    const t = convexTest(schema);
    const userId = await t.run((ctx) => ctx.db.insert("users", {}));
    const caller = t.withIdentity({ subject: userId });
    const saved = await caller.mutation(api.dailyLogs.saveDailyLog, { date: today, ...remaining });
    expect(saved.created).toBe(true);
    await caller.mutation(api.dailyLogs.updateDailyLog, { logId: saved.logId, sleepHours: 8 });
    const log = await caller.query(api.dailyLogs.getLogForDate, { date: today });
    expect(log).toMatchObject({ ...remaining, sleepHours: 8, userId, date: today });
    expect(log.codingHours).toBeUndefined();
    expect(log.problemsSolved).toBeUndefined();
    for (const key of Object.keys(retired)) {
      expect(log).not.toHaveProperty(key);
      expect(ALL_FIELDS).not.toContain(key);
      await expect(
        caller.mutation(api.dailyLogs.saveDailyLog, { date: today, ...remaining, [key]: 1 }),
      ).rejects.toThrow();
      await expect(
        caller.mutation(api.dailyLogs.updateDailyLog, { logId: saved.logId, [key]: 1 }),
      ).rejects.toThrow();
    }
    const dataset = await caller.query(api.analytics.getDataset, {});
    for (const key of Object.keys(retired)) expect(dataset[0]).not.toHaveProperty(key);
    await expect(
      t.mutation(api.dailyLogs.saveDailyLog, { date: today, ...remaining }),
    ).rejects.toThrow("Not signed in");
  });

  test("bounded cleanup removes only retired fields, preserves every log and is safe to rerun", async () => {
    const t = convexTest(compatibilitySchema);
    const before = await t.run(async (ctx) => {
      const userId = await ctx.db.insert("users", {});
      const ids = [];
      for (let i = 0; i < 103; i++) {
        ids.push(
          await ctx.db.insert("dailyLogs", {
            userId,
            date: shiftDateString(today, -i),
            ...remaining,
            codingHours: 4,
            problemsSolved: 2,
            isSeeded: i % 2 === 0,
            updatedAt: 123,
            ...(i < 102 ? retired : {}),
          }),
        );
      }
      return Promise.all(ids.map((id) => ctx.db.get(id)));
    });
    let cursor = null;
    let removed = 0;
    let batches = 0;
    while (true) {
      const result = await t.mutation(internal.retiredHabits.removeFieldsBatch, { cursor });
      removed += result.changed;
      batches++;
      if (result.done) break;
      cursor = result.cursor;
    }
    expect(batches).toBe(2);
    expect(removed).toBe(102);
    const after = await t.run((ctx) => ctx.db.query("dailyLogs").collect());
    expect(after).toHaveLength(before.length);
    const expected = before.map(
      ({
        coffeeIntake,
        aiToolUsageMinutes,
        taskDifficulty,
        experienceLevel,
        programmingScore,
        ...row
      }) => row,
    );
    expect(after).toEqual(expected);
    expect(
      (await t.mutation(internal.retiredHabits.removeFieldsBatch, { cursor: null })).changed,
    ).toBe(0);
  });

  test("history is recomputed at its original date with four signals, clearing unverifiable scores", async () => {
    const t = convexTest(schema);
    const historicDate = shiftDateString(today, -60);
    const { userId, historyId, unknownId } = await t.run(async (ctx) => {
      const userId = await ctx.db.insert("users", {});
      for (let i = 0; i < 28; i++) {
        await ctx.db.insert("dailyLogs", {
          userId,
          date: shiftDateString(historicDate, -i),
          codingHours: 4,
          ...remaining,
        });
      }
      const historyId = await ctx.db.insert("burnoutHistory", {
        userId,
        date: historicDate,
        score: 99,
        level: "high",
        sampleSize: 14,
        ranAt: 1,
        isSeeded: true,
      });
      const unknownId = await ctx.db.insert("burnoutHistory", {
        userId,
        date: today,
        score: 85,
        level: "high",
        sampleSize: 14,
        ranAt: 1,
      });
      return { userId, historyId, unknownId };
    });
    expect(
      (await t.mutation(internal.retiredHabits.refreshHistoryBatch, { cursor: null })).changed,
    ).toBe(2);
    const row = await t.run((ctx) => ctx.db.get(historyId));
    expect(row).toMatchObject({
      userId,
      date: historicDate,
      score: 0,
      level: "low",
      isSeeded: true,
    });
    expect(await t.run((ctx) => ctx.db.get(unknownId))).toBeNull();
  });

  test("rating-only cleanup leaves burnout history unchanged when refresh is disabled", async () => {
    const t = convexTest(compatibilitySchema);
    const historyId = await t.run(async (ctx) => {
      const userId = await ctx.db.insert("users", {});
      await ctx.db.insert("dailyLogs", { userId, date: today, ...remaining, ...retired });
      return ctx.db.insert("burnoutHistory", {
        userId,
        date: today,
        score: 86,
        level: "high",
        sampleSize: 14,
        ranAt: 123,
      });
    });
    expect(await t.action(internal.retiredHabits.run, { refreshHistory: false })).toEqual({
      logsScanned: 1,
      logsCleaned: 1,
      historyRefreshed: 0,
    });
    expect(await t.run((ctx) => ctx.db.get(historyId))).toMatchObject({ score: 86, ranAt: 123 });
  });
});
