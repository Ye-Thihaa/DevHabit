import assert from "node:assert/strict";
import test from "node:test";

import { LocalConvexEngine, createInitialLocalState } from "./local-convex-engine";
import { linearRegression, mean, pearson, shiftDateString, streaksFrom } from "./local-stats";

test("local-stats computes mean, pearson, regression, and streaks accurately", () => {
  assert.equal(mean([2, 4, 6]), 4);
  assert.equal(mean([]), null);

  const p = pearson([1, 2, 3, 4, 5], [2, 4, 6, 8, 10]);
  assert.equal(p.n, 5);
  assert.ok(p.r !== null && Math.abs(p.r - 1) < 1e-9);

  const fit = linearRegression([1, 2, 3, 4, 5], [3, 5, 7, 9, 11]);
  assert.ok(fit !== null);
  assert.ok(Math.abs(fit.slope - 2) < 1e-9);
  assert.ok(Math.abs(fit.intercept - 1) < 1e-9);

  const streak = streaksFrom(["2026-11-28", "2026-11-29", "2026-11-30"], "2026-11-30");
  assert.equal(streak.current, 3);
  assert.equal(streak.longest, 3);
  assert.equal(shiftDateString("2026-11-30", -1), "2026-11-29");
});

test("LocalConvexEngine serves populated analytics, profile, streak, and burnout queries", () => {
  const engine = new LocalConvexEngine({
    initialState: createInitialLocalState("2026-11-30"),
    persist: false,
  });

  const summary = engine.runQuery("analytics:getSummaryStats", { days: 7 }) as {
    daysLogged: number;
    commits: number;
    codingHours: number;
  };
  assert.ok(summary.daysLogged >= 5);
  assert.ok(summary.commits > 0);
  assert.ok(summary.codingHours > 0);

  // Referential stability for identical query/version
  const summary2 = engine.runQuery("analytics:getSummaryStats", { days: 7 });
  assert.strictEqual(summary, summary2);

  const matrix = engine.runQuery("analytics:getCorrelationMatrix", {}) as {
    totalDays: number;
    fields: unknown[];
  };
  assert.equal(matrix.totalDays, 45);
  assert.ok(matrix.fields.length >= 10);

  const burnout = engine.runQuery("burnout:getBurnoutRisk", {}) as {
    score: number | null;
    level: string | null;
  };
  assert.ok(typeof burnout.score === "number");
  assert.ok(burnout.level === "low" || burnout.level === "moderate" || burnout.level === "high");

  const prediction = engine.runQuery("predictions:predictOutput", {
    predictorField: "codingHours",
    outputField: "commits",
    plannedValue: 6,
    lag: 0,
  }) as { sampleSize: number; predicted: number | null };
  assert.ok(prediction.sampleSize >= 10);
  assert.ok(typeof prediction.predicted === "number");

  const languages = engine.runQuery("profile:getLanguageBreakdown", { days: 90 }) as {
    languages: { name: string }[];
  };
  assert.ok(languages.languages.length >= 3);

  const repos = engine.runQuery("profile:getRepoProfile", {}) as { owned: number; forks: number };
  assert.equal(repos.owned, 3);
  assert.equal(repos.forks, 1);
});

test("LocalConvexEngine mutations update state, invalidate cache, and notify subscribers", async () => {
  const engine = new LocalConvexEngine({
    initialState: createInitialLocalState("2026-11-30"),
    persist: false,
  });

  let notifications = 0;
  const unsub = engine.subscribe(() => {
    notifications += 1;
  });

  const today = new Date().toISOString().slice(0, 10);
  await engine.runMutation("dailyLogs:saveDailyLog", {
    date: today,
    codingHours: 6.5,
    sleepHours: 8,
    coffeeIntake: 2,
    aiToolUsageMinutes: 60,
    problemsSolved: 3,
    taskDifficulty: 3,
    experienceLevel: 4,
    programmingScore: 9,
  });
  assert.equal(notifications, 1);

  const saved = engine.runQuery("dailyLogs:getLogForDate", { date: today }) as {
    sleepHours: number;
    programmingScore: number;
  };
  assert.equal(saved.sleepHours, 8);
  assert.equal(saved.programmingScore, 9);

  await engine.runMutation("users:setGoals", { codingHours: 6, sleepHours: 8, commits: 5 });
  const snap = engine.runQuery("analytics:getTodaySnapshot", {}) as {
    referenceHours: number;
    referenceKind: string;
  };
  assert.equal(snap.referenceKind, "goal");
  assert.equal(snap.referenceHours, 6);

  const weekly = (await engine.runAction("weeklySummary:generateWeeklySummary", {
    startDate: "2026-11-24",
    endDate: "2026-11-30",
  })) as string;
  assert.ok(weekly.includes("2026-11-24"));

  const assessment = (await engine.runAction("burnout:getBurnoutAssessment", {})) as {
    headline: string | null;
  };
  assert.ok(typeof assessment.headline === "string" && assessment.headline.length > 0);

  unsub();
});
