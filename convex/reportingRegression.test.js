import { afterEach, expect, test, vi } from "vitest";
import { convexTest } from "convex-test";
import schema from "./schema.js";
import { api } from "./_generated/api";
import { daysAgoStr } from "../src/lib/dates";
const modules = import.meta.glob("./**/*.{ts,js}");
const date = "2026-12-17";
const end = "2026-12-18";
const span = { startDate: date, endDate: end };
async function fixture() {
  const t = convexTest(schema, modules);
  const id = await t.run((ctx) => ctx.db.insert("users", { timezoneOffsetMinutes: 390 }));
  const user = t.withIdentity({ subject: id });
  const add = (table, row) => t.run((ctx) => ctx.db.insert(table, { userId: id, date, ...row }));
  return { t, user, add };
}
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
test.each([0, 23])("Daily log and Analytics use the same local day at %i:15", async (hour) => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 18, hour, 15));
  const { user } = await fixture();
  await user.mutation(api.dailyLogs.saveDailyLog, {
    date: end,
    sleepHours: 8,
    timezoneOffsetMinutes: -new Date().getTimezoneOffset(),
  });
  const snapshot = await user.query(api.analytics.getTodaySnapshot, {});
  const rows = await user.query(api.analytics.getDataset, {
    startDate: daysAgoStr(6),
    endDate: daysAgoStr(0),
  });
  expect(rows.map((row) => row.date)).toContain(snapshot.date);
});
test("Start-only date filter excludes earlier rows", async () => {
  const { user, add } = await fixture();
  await add("dailyLogs", { sleepHours: 6 });
  await add("dailyLogs", { date: end, sleepHours: 8 });
  const rows = await user.query(api.analytics.getDataset, { startDate: end });
  expect(rows.map((row) => row.date)).toEqual([end]);
});
test("End-only range cannot give over 100% completion", async () => {
  const { user, add } = await fixture();
  await add("dailyLogs", { sleepHours: 6 });
  await add("dailyLogs", { date: end, sleepHours: 8 });
  const quality = await user.query(api.analytics.getDataQuality, { endDate: date });
  expect(quality.fieldCompleteness.find((f) => f.key === "sleepHours").completeness).toBe(1);
});
test("Coverage does not label measured-only WakaTime and LeetCode dates as no data", async () => {
  const { user, add } = await fixture();
  await add("wakatimeDaily", { codingSeconds: 7200, fetchedAt: 1 });
  await add("leetcodeDaily", {
    date: end,
    totalSolved: 7,
    easySolved: 7,
    mediumSolved: 0,
    hardSolved: 0,
    daysSincePrevious: 1,
    solvedToday: 2,
    fetchedAt: 2,
  });
  const q = await user.query(api.analytics.getDataQuality, span);
  expect(q.coverage.missing).toBe(0);
  expect(q.coverage.otherMeasured).toBe(2);
});
test("Descriptive stats count missing calendar days in the selected range", async () => {
  const { user, add } = await fixture();
  await add("dailyLogs", { sleepHours: 6 });
  const stats = await user.query(api.analytics.getDescriptiveStats, span);
  expect(stats.rows.find((row) => row.key === "sleepHours").missingDays).toBe(1);
});
test("Generated GitHub-only data is disclosed in the weekly fallback", async () => {
  const { user, add } = await fixture();
  for (const key of ["GEMINI_API_KEY", "GROQ_API_KEY", "ANTHROPIC_API_KEY"]) vi.stubEnv(key, "");
  vi.stubGlobal(
    "fetch",
    vi.fn(() => {
      throw Error("External requests disabled");
    }),
  );
  await add("githubDaily", {
    isSeeded: true,
    commits: 9,
    pullRequestsOpened: 0,
    issuesOpened: 0,
    reviews: 0,
    detailLevel: "calendar",
    fetchedAt: 2,
  });
  const summary = await user.action(api.weeklySummary.generateWeeklySummary, span);
  expect(summary).toMatch(/demo data|synthetic|generated data/i);
});
test("Measured coding time stays distinct from typed hours in weekly summary input", async () => {
  const { user, add } = await fixture();
  await add("dailyLogs", { codingHours: 1, sleepHours: 7 });
  await add("wakatimeDaily", { codingSeconds: 7200, fetchedAt: 1 });
  vi.stubEnv("GEMINI_API_KEY", "test-placeholder");
  let prompt = "";
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url, opts) => {
      prompt = JSON.parse(opts.body).contents[0].parts[0].text;
      return Response.json({ candidates: [{ content: { parts: [{ text: "test summary" }] } }] });
    }),
  );
  await user.action(api.weeklySummary.generateWeeklySummary, span);
  const rows = JSON.parse(
    prompt.split("Week's data as JSON:\n")[1].split("\n\nDescriptive summary")[0],
  );
  expect(rows[0].selfReported.codingHours).toBeNull();
  expect(rows[0].measuredFromWakatime.codingHours).toBe(2);
});
test("Private log permissions keep two fixture accounts separate for reads, edits and deletes", async () => {
  const { t, user, add } = await fixture();
  const logId = await add("dailyLogs", { sleepHours: 6 });
  const otherId = await t.run((ctx) => ctx.db.insert("users", {}));
  const other = t.withIdentity({ subject: otherId });
  expect(await other.query(api.dailyLogs.getLogForDate, { date })).toBeNull();
  await expect(
    other.mutation(api.dailyLogs.updateDailyLog, { logId, sleepHours: 8 }),
  ).rejects.toThrow("Not authorized");
  await expect(other.mutation(api.dailyLogs.deleteDailyLog, { logId })).rejects.toThrow(
    "Not authorized",
  );
  expect((await user.query(api.dailyLogs.getLogForDate, { date })).sleepHours).toBe(6);
});
test("Profile hides both new and cleared WakaTime credentials", async () => {
  const { user } = await fixture();
  await user.mutation(api.users.setWakatimeApiKey, { wakatimeApiKey: "test-placeholder-9876" });
  const profile = await user.query(api.users.getCurrentUser, {});
  expect(profile).toMatchObject({ hasWakatime: true, wakatimeLastFour: "9876" });
  expect(JSON.stringify(profile)).not.toContain("test-placeholder");
  await user.mutation(api.users.clearWakatimeApiKey, {});
  expect(await user.query(api.users.getCurrentUser, {})).toMatchObject({
    hasWakatime: false,
    wakatimeLastFour: null,
  });
});
test("A signed-out user cannot save daily logs and receives no personal dashboard data", async () => {
  const { t } = await fixture();
  await expect(t.mutation(api.dailyLogs.saveDailyLog, { date, sleepHours: 6 })).rejects.toThrow(
    "Not signed in",
  );
  expect(await t.query(api.analytics.getDataset, span)).toEqual([]);
  expect(await t.query(api.users.getCurrentUser, {})).toBeNull();
});

test("Calendar bounds reject invalid or reversed dates and include completely empty days", async () => {
  const { user } = await fixture();
  await expect(user.query(api.analytics.getDataset, { startDate: "2026-02-30" })).rejects.toThrow(
    "calendar date",
  );
  await expect(
    user.query(api.analytics.getDataset, { startDate: end, endDate: date }),
  ).rejects.toThrow("Start date");
  const empty = await user.query(api.analytics.getDataQuality, span);
  expect(empty).toMatchObject({ calendarDays: 2, coverage: { missing: 2 }, longestGap: 2 });
});

test("Averages and correlations distinguish measured hours from mixed sources", async () => {
  const { user, add } = await fixture();
  await add("wakatimeDaily", { codingSeconds: 7200, fetchedAt: 1 });
  const stats = await user.query(api.analytics.getDescriptiveStats, span);
  expect(stats.rows.find((row) => row.key === "codingHours")).toMatchObject({
    source: "wakatime",
    mean: 2,
  });
  await add("dailyLogs", { date: end, sleepHours: 7, codingHours: 1 });
  const mixed = await user.query(api.analytics.getDescriptiveStats, span);
  expect(mixed.rows.find((row) => row.key === "codingHours")).toMatchObject({
    source: "mixed",
    mean: 1.5,
  });
  const matrix = await user.query(api.analytics.getCorrelationMatrix, span);
  expect(matrix.fields.find((row) => row.key === "codingHours").source).toBe("mixed");
});
