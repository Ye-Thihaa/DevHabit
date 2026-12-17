import { convexTest } from "convex-test";
import { afterEach, expect, test, vi } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";

afterEach(() => {
  vi.useRealTimers();
});

test("Yangon midnight allows today's save and edit, including a direct visit before timezone sync", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-16T17:30:00Z"));
  const t = convexTest(schema);
  const subject = await t.run((ctx) => ctx.db.insert("users", {}));
  const user = t.withIdentity({ subject });
  const date = "2026-12-17";
  const save = (args) =>
    user.mutation(api.dailyLogs.saveDailyLog, { date, sleepHours: 7, ...args });
  const first = await save({ timezoneOffsetMinutes: 390 });
  expect(first.created).toBe(true);
  expect(await save({ sleepHours: 8 })).toMatchObject({ created: false, logId: first.logId });
  const log = await user.query(api.dailyLogs.getLogForDate, { date });
  expect(log.sleepHours).toBe(8);
  expect(log).not.toHaveProperty("timezoneOffsetMinutes");
  expect((await user.query(api.analytics.getTodaySnapshot, {})).date).toBe(date);
  expect(await user.query(api.streaks.getLoggingStreak, {})).toMatchObject({
    today: date,
    loggedToday: true,
  });
  await expect(save({ date: "2026-12-18" })).rejects.toThrow("hasn't happened");
  await expect(save({ date: "2026-02-30" })).rejects.toThrow("valid calendar date");
  await expect(save({ timezoneOffsetMinutes: 841 })).rejects.toThrow("out of range");
});

test("a user west of UTC cannot log tomorrow during the UTC date change", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-17T03:00:00Z"));
  const t = convexTest(schema);
  const subject = await t.run((ctx) => ctx.db.insert("users", { timezoneOffsetMinutes: -300 }));
  const user = t.withIdentity({ subject });
  await expect(
    user.mutation(api.dailyLogs.saveDailyLog, { date: "2026-12-17", sleepHours: 8 }),
  ).rejects.toThrow("hasn't happened");
});
