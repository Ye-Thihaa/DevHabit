import { convexTest } from "convex-test";
import { describe, expect, test } from "vitest";
import { api, internal } from "./_generated/api";
import schema from "./schema";
import { shiftDateString } from "./lib/stats.js";

async function signInAs(t, userId) {
  return t.withIdentity({ subject: userId });
}

async function makeUser(t) {
  return await t.run(async (ctx) => ctx.db.insert("users", {}));
}

const TODAY = new Date().toISOString().slice(0, 10);

describe("measurement provenance", () => {
  test("filters each source separately on mixed dates and retains clean LeetCode-only days", async () => {
    const t = convexTest(schema);
    const userId = await makeUser(t);
    const user = await signInAs(t, userId);
    const previous = shiftDateString(TODAY, -1);
    const earlier = shiftDateString(TODAY, -2);
    const seeded = { userId, date: TODAY, isSeeded: true, fetchedAt: 0 };
    const solved = {
      totalSolved: 10,
      easySolved: 10,
      mediumSolved: 0,
      hardSolved: 0,
      solvedToday: 2,
      daysSincePrevious: 1,
    };
    await t.run(async (ctx) => {
      await ctx.db.insert("dailyLogs", { userId, date: TODAY, codingHours: 2, sleepHours: 8 });
      await ctx.db.insert("githubDaily", {
        ...seeded,
        commits: 20,
        reviews: 7,
        issuesOpened: 2,
        pullRequestsOpened: 5,
        detailLevel: "detailed",
        additions: 99,
      });
      await ctx.db.insert("wakatimeDaily", {
        ...seeded,
        codingSeconds: 18000,
        longestSessionMinutes: 150,
      });
      await ctx.db.insert("burnoutHistory", {
        userId,
        date: TODAY,
        isSeeded: true,
        score: 75,
        level: "high",
        sampleSize: 14,
        ranAt: 0,
      });
      await ctx.db.insert("leetcodeDaily", { ...seeded, ...solved });
      await ctx.db.insert("leetcodeDaily", { ...solved, userId, date: previous, fetchedAt: 0 });
      await ctx.db.insert("dailyLogs", { userId, date: earlier, isSeeded: true, sleepHours: 4 });
      await ctx.db.insert("wakatimeDaily", {
        userId,
        date: earlier,
        codingSeconds: 3600,
        fetchedAt: 0,
      });
    });
    const read = () => user.query(api.analytics.getDataset, { includeSeeded: false });
    const demo = await user.query(api.analytics.getDataset, {});
    expect(demo.at(-1)).toMatchObject({ isSeeded: true, codingHours: 5, commits: 20 });
    const rows = await read();
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({ date: earlier, codingHours: 1, hasSelfReported: false });
    expect(rows[1]).toMatchObject({
      date: previous,
      problemsSolved: 2,
      problemsSolvedSource: "leetcode",
    });
    expect(rows[2]).toMatchObject({
      date: TODAY,
      codingHours: 2,
      hasGithub: false,
      hasWakatime: false,
      hasLeetcode: false,
      burnoutScore: null,
      isSeeded: false,
    });
    expect((await user.query(api.analytics.getTodaySnapshot, {})).codingHours).toBe(2);
    await t.mutation(internal.github.writeCalendarDays, {
      userId,
      rows: [{ date: TODAY, commits: 3, reviews: 1, issuesOpened: 0, pullRequestsOpened: 0 }],
    });
    await t.mutation(internal.wakatime.writeWakatimeDays, {
      userId,
      rows: [{ date: TODAY, codingSeconds: 10800, projects: [], languages: [] }],
    });
    expect((await read()).at(-1)).toMatchObject({
      commits: 3,
      additions: null,
      githubDetailLevel: "calendar",
      codingHours: 3,
      longestSessionMinutes: null,
    });
  });

  test("a real LeetCode sync never subtracts a synthetic baseline", async () => {
    const t = convexTest(schema);
    const userId = await makeUser(t);
    const totals = { userId, totalSolved: 10, easySolved: 10, mediumSolved: 0, hardSolved: 0 };
    await t.run(async (ctx) => {
      for (const date of [TODAY, shiftDateString(TODAY, -1)]) {
        await ctx.db.insert("leetcodeDaily", {
          ...totals,
          date,
          isSeeded: true,
          fetchedAt: 0,
          solvedToday: 4,
          daysSincePrevious: 1,
        });
      }
    });
    const result = await t.mutation(internal.leetcode.writeSnapshot, { ...totals, date: TODAY });
    expect(result.solvedToday).toBeUndefined();
    const user = await signInAs(t, userId);
    expect(await user.query(api.analytics.getDataset, { includeSeeded: false })).toEqual([]);
  });
});

describe("buildDataset coding-hours priority", () => {
  test("WakaTime's measured hours override the self-reported figure for the same day", async () => {
    const t = convexTest(schema);
    const userId = await makeUser(t);
    const asUser = await signInAs(t, userId);

    await t.run(async (ctx) => {
      await ctx.db.insert("dailyLogs", {
        userId,
        date: TODAY,
        codingHours: 2, // self-reported, should be overridden
        sleepHours: 7,
        problemsSolved: 1,
      });
      await ctx.db.insert("wakatimeDaily", {
        userId,
        date: TODAY,
        codingSeconds: 3600 * 5, // 5 hours measured
        fetchedAt: Date.now(),
      });
    });

    const rows = await asUser.query(api.analytics.getDataset, {});
    const row = rows.find((r) => r.date === TODAY);
    expect(row.codingHours).toBe(5);
  });

  test("a zero-second WakaTime day falls back to self-reported, not a confident zero", async () => {
    const t = convexTest(schema);
    const userId = await makeUser(t);
    const asUser = await signInAs(t, userId);

    await t.run(async (ctx) => {
      await ctx.db.insert("dailyLogs", {
        userId,
        date: TODAY,
        codingHours: 4,
        sleepHours: 7,
        problemsSolved: 1,
      });
      // e.g. a day before WakaTime was installed — the API can't tell that
      // apart from a genuine zero-coding day.
      await ctx.db.insert("wakatimeDaily", {
        userId,
        date: TODAY,
        codingSeconds: 0,
        fetchedAt: Date.now(),
      });
    });

    const rows = await asUser.query(api.analytics.getDataset, {});
    expect(rows.find((r) => r.date === TODAY).codingHours).toBe(4);
  });

  test("without WakaTime data, the self-reported figure is used as-is", async () => {
    const t = convexTest(schema);
    const userId = await makeUser(t);
    const asUser = await signInAs(t, userId);

    await t.run(async (ctx) => {
      await ctx.db.insert("dailyLogs", {
        userId,
        date: TODAY,
        codingHours: 3,
        sleepHours: 7,
        problemsSolved: 1,
      });
    });

    const rows = await asUser.query(api.analytics.getDataset, {});
    expect(rows.find((r) => r.date === TODAY).codingHours).toBe(3);
  });
});

describe("getTodaySnapshot", () => {
  test("returns null when not signed in", async () => {
    const t = convexTest(schema);
    expect(await t.query(api.analytics.getTodaySnapshot, {})).toBeNull();
  });

  test("a brand-new user with no data at all gets a neutral default reference", async () => {
    const t = convexTest(schema);
    const userId = await makeUser(t);
    const asUser = await signInAs(t, userId);

    const snapshot = await asUser.query(api.analytics.getTodaySnapshot, {});
    expect(snapshot.codingHours).toBeNull();
    expect(snapshot.source).toBeNull();
    expect(snapshot.referenceHours).toBe(4);
    expect(snapshot.referenceIsPersonal).toBe(false);
  });

  test("today's WakaTime hours are reported with source 'wakatime'", async () => {
    const t = convexTest(schema);
    const userId = await makeUser(t);
    const asUser = await signInAs(t, userId);

    await t.run(async (ctx) => {
      await ctx.db.insert("wakatimeDaily", {
        userId,
        date: TODAY,
        codingSeconds: 3600 * 2.5,
        fetchedAt: Date.now(),
      });
    });

    const snapshot = await asUser.query(api.analytics.getTodaySnapshot, {});
    expect(snapshot.codingHours).toBe(2.5);
    expect(snapshot.source).toBe("wakatime");
  });

  test("5+ days of trailing history switches the reference to a personal average", async () => {
    const t = convexTest(schema);
    const userId = await makeUser(t);
    const asUser = await signInAs(t, userId);

    await t.run(async (ctx) => {
      for (let i = 1; i <= 5; i++) {
        await ctx.db.insert("wakatimeDaily", {
          userId,
          date: shiftDateString(TODAY, -i),
          codingSeconds: 3600 * 6, // 6h every prior day
          fetchedAt: Date.now(),
        });
      }
    });

    const snapshot = await asUser.query(api.analytics.getTodaySnapshot, {});
    expect(snapshot.referenceIsPersonal).toBe(true);
    expect(snapshot.referenceHours).toBe(6);
  });
});
