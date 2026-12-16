import { convexTest } from "convex-test";
import { afterEach, describe, expect, test, vi } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";

const today = new Date().toISOString().slice(0, 10);
const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
async function setup() {
  const t = convexTest(schema);
  const userId = await t.run((ctx) =>
    ctx.db.insert("users", {
      githubUsername: "audit-user",
      wakatimeApiKey: "test-oauth",
      leetcodeUsername: "audit-user",
      timezoneOffsetMinutes: 0,
    }),
  );
  return { t, user: t.withIdentity({ subject: userId }) };
}
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("UI sync keeps data and skips the removed ingestion log", () => {
  test("the complete-demo UI action seeds data without log history", async () => {
    vi.stubEnv("ALLOW_SEED_DATA", "true");
    const { t, user } = await setup();
    const result = await user.mutation(api.seed.seedCompleteDemoData, {
      days: 14,
      seed: 42,
      recordLog: false,
    });
    expect(result.dailyLogs.written).toBeGreaterThan(0);
    expect(await t.run((ctx) => ctx.db.query("syncRuns").collect())).toHaveLength(0);
    expect(await t.run((ctx) => ctx.db.query("dailyLogs").collect())).toHaveLength(14);
  });
  test("GitHub calendar sync still writes contribution data", async () => {
    vi.stubEnv("GITHUB_TOKEN", "test-token");
    const { t, user } = await setup();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        json({
          data: {
            user: {
              contributionsCollection: {
                contributionCalendar: {
                  weeks: [{ contributionDays: [{ date: today, contributionCount: 3 }] }],
                },
              },
            },
          },
        }),
      ),
    );
    await user.action(api.github.backfillCalendar, { days: 1, recordLog: false });
    const rows = await t.run((ctx) => ctx.db.query("githubDaily").collect());
    expect(rows[0].commits).toBe(3);
    expect(await t.run((ctx) => ctx.db.query("syncRuns").collect())).toHaveLength(0);
  });
  test("GitHub repo and detail sync keep their writes", async () => {
    vi.stubEnv("GITHUB_TOKEN", "test-token");
    const { t, user } = await setup();
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockImplementation(async () =>
          json([{ full_name: "audit/project", pushed_at: "2000-01-01T00:00:00Z" }]),
        ),
    );
    await user.action(api.github.syncRepoProfile, { recordLog: false });
    await user.action(api.github.syncCommitDetail, {
      startDate: today,
      endDate: today,
      recordLog: false,
    });
    expect(await t.run((ctx) => ctx.db.query("githubRepos").collect())).toHaveLength(1);
    expect(await t.run((ctx) => ctx.db.query("githubDaily").collect())).toHaveLength(1);
    expect(await t.run((ctx) => ctx.db.query("syncRuns").collect())).toHaveLength(0);
  });
  test("WakaTime writes durations without a UI log entry", async () => {
    const { t, user } = await setup();
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockImplementation(async (url) =>
          json(
            url.includes("summaries")
              ? { data: [{ range: { date: today }, grand_total: { total_seconds: 3600 } }] }
              : { data: [{ time: 1000, duration: 3600 }] },
          ),
        ),
    );
    await user.action(api.wakatime.syncRecent, { days: 1, recordLog: false });
    const rows = await t.run((ctx) => ctx.db.query("wakatimeDaily").collect());
    expect(rows[0].codingSeconds).toBe(3600);
    expect(rows[0].longestSessionMinutes).toBe(60);
    expect(await t.run((ctx) => ctx.db.query("syncRuns").collect())).toHaveLength(0);
  });
  test("LeetCode still writes the measured snapshot", async () => {
    const { t, user } = await setup();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        json({
          data: {
            matchedUser: {
              submitStatsGlobal: { acSubmissionNum: [{ difficulty: "All", count: 50 }] },
            },
          },
        }),
      ),
    );
    await user.action(api.leetcode.syncNow, { recordLog: false });
    const rows = await t.run((ctx) => ctx.db.query("leetcodeDaily").collect());
    expect(rows[0].totalSolved).toBe(50);
    expect(await t.run((ctx) => ctx.db.query("syncRuns").collect())).toHaveLength(0);
  });
  test.each(["github", "wakatime", "leetcode"])(
    "%s failure remains visible without writing a UI log",
    async (provider) => {
      vi.stubEnv("GITHUB_TOKEN", "test-token");
      const { t, user } = await setup();
      vi.stubGlobal(
        "fetch",
        vi.fn().mockImplementation(async () => json({ error: "test failure" }, 401)),
      );
      const reference =
        provider === "github"
          ? api.github.backfillCalendar
          : provider === "wakatime"
            ? api.wakatime.syncRecent
            : api.leetcode.syncNow;
      await expect(user.action(reference, { recordLog: false })).rejects.toThrow();
      expect(await t.run((ctx) => ctx.db.query("syncRuns").collect())).toHaveLength(0);
    },
  );
});

describe("metric completeness", () => {
  test("uses calendar days, counts zero and excludes missing values", async () => {
    const { t, user } = await setup();
    // Write through the existing ingestion mutation's data shape, preserving gaps.
    const current = await user.query(api.users.getCurrentUser, {});
    await t.run((ctx) =>
      ctx.db.insert("githubDaily", {
        userId: current._id,
        date: today,
        commits: 0,
        pullRequestsOpened: 0,
        issuesOpened: 0,
        reviews: 0,
        detailLevel: "calendar",
        fetchedAt: Date.now(),
      }),
    );
    const start = new Date(new Date(today).getTime() - 2 * 86400000).toISOString().slice(0, 10);
    const quality = await user.query(api.analytics.getDataQuality, {
      startDate: start,
      endDate: today,
    });
    expect(quality.calendarDays).toBe(3);
    expect(quality.fieldCompleteness.find((field) => field.key === "commits")).toMatchObject({
      present: 1,
      completeness: 1 / 3,
    });
    expect(quality.fieldCompleteness.find((field) => field.key === "additions")).toMatchObject({
      present: 0,
      completeness: 0,
    });
    expect(quality).not.toHaveProperty("syncRuns");
  });
});
