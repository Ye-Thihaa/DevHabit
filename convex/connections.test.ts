/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { afterEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import schema from "./schema.js";
const modules = import.meta.glob("./**/*.{js,ts}");
const today = new Date().toISOString().slice(0, 10);
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
async function setup() {
  const t = convexTest(schema, modules);
  const userId = await t.run((ctx) =>
    ctx.db.insert("users", {
      githubUsername: "builder",
      wakatimeApiKey: "private-oauth-token",
      leetcodeUsername: "builder",
    }),
  );
  return { t, userId, user: t.withIdentity({ subject: userId }) };
}
describe("current connection health", () => {
  test("saved credentials are not proof of a successful connection", async () => {
    const { user } = await setup();
    const health = await user.query(api.connections.getHealth, { provider: "wakatime" });
    expect(health).toMatchObject({
      configured: true,
      outcome: null,
      lastSuccessAt: null,
      facts: null,
    });
    expect(JSON.stringify(health)).not.toContain("private-oauth-token");
  });
  test("the first failed sync shows action needed without a successful range", async () => {
    const { user } = await setup();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async () => json({ error: "Invalid token" }, 401)),
    );
    await expect(user.action(api.wakatime.syncRecent, { recordLog: false })).rejects.toThrow();
    expect(await user.query(api.connections.getHealth, { provider: "wakatime" })).toMatchObject({
      outcome: "error",
      errorCode: "credentials",
      lastSuccessAt: null,
      facts: null,
    });
  });
  test("records zero-activity successful syncs without recreating history logs", async () => {
    const { t, user } = await setup();
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockImplementation(async (url: string) =>
          json(
            url.includes("summaries")
              ? { data: [{ range: { date: today }, grand_total: { total_seconds: 0 } }] }
              : { data: [] },
          ),
        ),
    );
    await user.action(api.wakatime.syncRecent, { days: 1, recordLog: false });
    const health = await user.query(api.connections.getHealth, { provider: "wakatime" });
    expect(health).toMatchObject({
      outcome: "success",
      facts: { activity: 0, records: 1, unit: "seconds", startDate: today, endDate: today },
    });
    expect(health.lastSuccessAt).not.toBeNull();
    await t.run(async (ctx) => {
      expect(await ctx.db.query("syncRuns").take(1)).toEqual([]);
      expect(await ctx.db.query("wakatimeDaily").take(1)).toHaveLength(1);
    });
  });
  test("a rejected sync preserves successful data and stores a safe error category", async () => {
    const { user } = await setup();
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockImplementation(async (url: string) =>
          json(
            url.includes("summaries")
              ? { data: [{ range: { date: today }, grand_total: { total_seconds: 89 } }] }
              : { data: [] },
          ),
        ),
    );
    await user.action(api.wakatime.syncRecent, { recordLog: false });
    const before = await user.query(api.connections.getHealth, { provider: "wakatime" });
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockImplementation(async () =>
          json({ message: "Bad credentials private-oauth-token" }, 401),
        ),
    );
    await expect(user.action(api.wakatime.syncRecent, { recordLog: false })).rejects.toThrow();
    const after = await user.query(api.connections.getHealth, { provider: "wakatime" });
    expect(after).toMatchObject({
      outcome: "error",
      errorCode: "credentials",
      lastSuccessAt: before.lastSuccessAt,
      facts: { activity: 89 },
    });
    expect(JSON.stringify(after)).not.toContain("private-oauth-token");
  });
  test("new credentials reset verification, and stale completions cannot validate them", async () => {
    const { t, user, userId } = await setup();
    const key = await t.query(internal.connections.getConfiguration, {
      userId,
      provider: "wakatime",
    });
    await user.mutation(api.users.setWakatimeApiKey, { wakatimeApiKey: "replacement-token" });
    await t.mutation(internal.connections.record, {
      userId,
      provider: "wakatime",
      configurationKey: key!,
      startedAt: Date.now(),
      outcome: "success",
      facts: { startDate: today, endDate: today, records: 1, activity: 100, unit: "seconds" },
    });
    expect(await user.query(api.connections.getHealth, { provider: "wakatime" })).toMatchObject({
      outcome: null,
      facts: null,
    });
    expect(
      await t.query(internal.connections.getConfiguration, {
        userId,
        provider: "wakatime",
        revision: 0,
      }),
    ).toBeNull();
    await user.mutation(api.users.clearWakatimeApiKey, {});
    expect(await user.query(api.connections.getHealth, { provider: "wakatime" })).toMatchObject({
      configured: false,
      outcome: null,
    });
  });
  test("keeps the newest started attempt when concurrent results finish out of order", async () => {
    const { t, userId, user } = await setup();
    const key = await t.query(internal.connections.getConfiguration, {
      userId,
      provider: "github",
    });
    const base = { userId, provider: "github" as const, configurationKey: key! };
    await t.mutation(internal.connections.record, {
      ...base,
      startedAt: 100,
      outcome: "success",
      facts: { startDate: today, endDate: today, records: 1, activity: 2, unit: "contributions" },
    });
    await t.mutation(internal.connections.record, {
      ...base,
      startedAt: 200,
      outcome: "error",
      errorCode: "access",
    });
    await t.mutation(internal.connections.record, {
      ...base,
      startedAt: 150,
      outcome: "success",
      facts: { startDate: today, endDate: today, records: 1, activity: 99, unit: "contributions" },
    });
    expect(await user.query(api.connections.getHealth, { provider: "github" })).toMatchObject({
      outcome: "error",
      errorCode: "access",
      facts: { activity: 2 },
    });
    await t.run(async (ctx) => {
      expect(await ctx.db.query("connectionHealth").take(5)).toHaveLength(1);
    });
  });
  test("health is private and baseline LeetCode values stay unknown", async () => {
    const { t, user } = await setup();
    await expect(t.query(api.connections.getHealth, { provider: "leetcode" })).rejects.toThrow(
      "Not signed in",
    );
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async () =>
        json({
          data: {
            matchedUser: {
              submitStatsGlobal: { acSubmissionNum: [{ difficulty: "All", count: 42 }] },
            },
          },
        }),
      ),
    );
    await user.action(api.leetcode.syncNow, { recordLog: false });
    expect(await user.query(api.connections.getHealth, { provider: "leetcode" })).toMatchObject({
      outcome: "success",
      facts: { activity: null, records: 1 },
    });
    const otherId = await t.run((ctx) => ctx.db.insert("users", {}));
    expect(
      await t
        .withIdentity({ subject: otherId })
        .query(api.connections.getHealth, { provider: "leetcode" }),
    ).toMatchObject({ configured: false, facts: null });
  });
  test("GitHub reviews and PRs count as received activity even with no commits", async () => {
    const { user } = await setup();
    vi.stubEnv("GITHUB_TOKEN", "server-token");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async () =>
        json({
          data: {
            user: {
              contributionsCollection: {
                contributionCalendar: {
                  weeks: [{ contributionDays: [{ date: today, contributionCount: 2 }] }],
                },
                pullRequestContributionsByRepository: [
                  { contributions: { nodes: [{ occurredAt: `${today}T10:00:00Z` }] } },
                ],
                pullRequestReviewContributionsByRepository: [
                  { contributions: { nodes: [{ occurredAt: `${today}T11:00:00Z` }] } },
                ],
              },
            },
          },
        }),
      ),
    );
    await user.action(api.github.backfillCalendar, { days: 1, recordLog: false });
    expect(await user.query(api.connections.getHealth, { provider: "github" })).toMatchObject({
      outcome: "success",
      facts: { activity: 2 },
    });
  });
});
