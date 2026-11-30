import { internalMutation, internalQuery } from "./_generated/server";
import { internal } from "./_generated/api";
import { v, ConvexError } from "convex/values";
import { dateRange, shiftDateString } from "./lib/stats.js";
import { computeSeedLogRow, mulberry32, requireSeedingEnabled, round } from "./seed.js";
import { deltaFrom } from "./leetcode.js";
import { computeBurnoutRisk } from "./burnout.js";

// Admin-only demo seeding, invoked from the CLI (never from the client —
// there is no public mutation here), for filling a presentation dataset
// without waiting on a real GitHub/WakaTime history to accumulate:
//
//   npx convex run seedAdmin:seedDemoDataForUser '{"userId":"...","days":30}'
//
// seed.js already accepts that dailyLogs (self-reported) can be fabricated,
// clearly flagged with isSeeded — that's what a user would have typed, and
// nobody outside the account can verify it either way. githubDaily is
// different: it's the app's whole "measured, not typed in" promise, so this
// only ever fills dates that have no real (non-seeded) row yet. A real sync
// always wins and is never overwritten here.

function isWeekendDate(date) {
  const weekday = new Date(date + "T00:00:00Z").getUTCDay();
  return weekday === 0 || weekday === 6;
}

// Plausible commit-shaped numbers for a demo day. Weekdays busier than
// weekends, with a chance of a quiet day either way — a flat every-day-the-
// same pattern would be the first thing a reviewer notices as fake.
function computeSeedGithubRow(rand, { isWeekend }) {
  const quietDay = rand() < (isWeekend ? 0.55 : 0.15);
  const commits = quietDay ? 0 : Math.round(1 + rand() * (isWeekend ? 5 : 11));

  const buckets = { night: 0, morning: 0, afternoon: 0, evening: 0 };
  const bucketNames = ["night", "morning", "afternoon", "evening"];
  // Slight evening/night lean, matching the kind of pattern the burnout card
  // is built to notice — makes the demo's "late-night share" number move.
  const weights = [0.12, 0.2, 0.33, 0.35];
  for (let i = 0; i < commits; i++) {
    const r = rand();
    let acc = 0;
    let chosen = bucketNames[bucketNames.length - 1];
    for (let b = 0; b < bucketNames.length; b++) {
      acc += weights[b];
      if (r <= acc) {
        chosen = bucketNames[b];
        break;
      }
    }
    buckets[chosen]++;
  }

  const additionsRaw = commits === 0 ? 0 : Math.round(commits * (30 + rand() * 180));
  const deletionsRaw = Math.round(additionsRaw * (0.15 + rand() * 0.35));
  const filesExcluded = commits === 0 ? 0 : Math.round(rand() * commits * 0.4);
  const additions = Math.round(additionsRaw * 0.85);
  const deletions = Math.round(deletionsRaw * 0.85);
  const filesChanged = commits === 0 ? 0 : Math.max(1, Math.round(commits * (1.2 + rand() * 2)));

  return {
    commits,
    pullRequestsOpened: rand() < 0.18 ? Math.round(1 + rand() * 2) : 0,
    issuesOpened: rand() < 0.1 ? 1 : 0,
    reviews: rand() < 0.15 ? Math.round(1 + rand() * 2) : 0,
    additions,
    deletions,
    additionsRaw,
    deletionsRaw,
    filesChanged,
    filesExcluded,
    reposTouched: commits === 0 ? 0 : 1,
    commitsByBucket: buckets,
    detailLevel: "detailed",
  };
}

// leetcodeDaily is a running-totals snapshot, not an independent per-day
// fact like githubDaily — so this walks the window day by day, accumulating
// a plausible solved count, and reuses leetcode.js's own deltaFrom to turn
// each day's totals into the same solvedToday/daysSincePrevious shape a real
// sync would produce.
//
// Totals can only go up, and the window's last day is usually a real synced
// row (from leetcode.syncNow) rather than a fabricated one — so this anchors
// the fabricated ramp to land just under whatever total already exists on or
// before endDate, instead of picking a random baseline that could jump or
// even go backwards relative to the real number.
async function seedLeetcodeRows(ctx, userId, { startDate, endDate, rand }) {
  const priorRows = await ctx.db
    .query("leetcodeDaily")
    .withIndex("by_user_and_date", (q) => q.eq("userId", userId).lte("date", endDate))
    .collect();
  const anchorRow = priorRows.sort((a, b) => a.date.localeCompare(b.date)).at(-1) ?? null;

  const anchor = anchorRow
    ? {
        easySolved: anchorRow.easySolved,
        mediumSolved: anchorRow.mediumSolved,
        hardSolved: anchorRow.hardSolved,
      }
    : {
        easySolved: Math.round(80 + rand() * 40),
        mediumSolved: Math.round(40 + rand() * 30),
        hardSolved: Math.round(8 + rand() * 10),
      };

  // Problems "gained" across the fabricated window, so day 1 opens lower and
  // ramps up to the anchor rather than being flat until a sudden last-day jump.
  const gain = Math.round(15 + rand() * 45);
  let cumEasy = Math.max(0, anchor.easySolved - Math.round(gain * 0.55));
  let cumMedium = Math.max(0, anchor.mediumSolved - Math.round(gain * 0.3));
  let cumHard = Math.max(0, anchor.hardSolved - Math.round(gain * 0.15));

  let written = 0;
  let skippedReal = 0;
  let previous = null;

  for (const date of dateRange(startDate, endDate)) {
    const existing = await ctx.db
      .query("leetcodeDaily")
      .withIndex("by_user_and_date", (q) => q.eq("userId", userId).eq("date", date))
      .unique();

    if (existing) {
      // Real row (whether it's the anchor itself or an earlier real sync) —
      // never overwritten, and it becomes the baseline the next fabricated
      // day diffs against.
      if (existing.isSeeded !== true) skippedReal++;
      previous = {
        date,
        totalSolved: existing.totalSolved,
        easySolved: existing.easySolved,
        mediumSolved: existing.mediumSolved,
        hardSolved: existing.hardSolved,
      };
      if (existing.isSeeded !== true) continue;
    }

    const isWeekend = isWeekendDate(date);
    const solvesToday =
      rand() < (isWeekend ? 0.35 : 0.55) ? Math.round(1 + rand() * (isWeekend ? 1 : 2)) : 0;
    for (let i = 0; i < solvesToday; i++) {
      const r = rand();
      if (r < 0.55) cumEasy = Math.min(cumEasy + 1, anchor.easySolved);
      else if (r < 0.85) cumMedium = Math.min(cumMedium + 1, anchor.mediumSolved);
      else cumHard = Math.min(cumHard + 1, anchor.hardSolved);
    }

    const totals = {
      date,
      totalSolved: cumEasy + cumMedium + cumHard,
      easySolved: cumEasy,
      mediumSolved: cumMedium,
      hardSolved: cumHard,
    };
    const delta = deltaFrom(totals, previous);
    const row = { ...totals, ...delta, isSeeded: true, fetchedAt: Date.now() };

    if (existing) {
      await ctx.db.patch(existing._id, row);
    } else {
      await ctx.db.insert("leetcodeDaily", { userId, ...row });
    }
    previous = totals;
    written++;
  }

  return { written, skippedReal };
}

// Matches burnout.js's WINDOW_DAYS — the score compares the most recent 14
// days against the 14 before that, so a demo scenario has to place its
// "before" and "after" halves on exactly that boundary to land cleanly.
const BURNOUT_WINDOW_DAYS = 14;

// Deliberately shaped to max out every component burnout.getBurnoutRisk
// checks (see convex/burnout.js): sleep down, coding hours up while commits
// fall, more late-night commits, difficulty and coffee up. "healthy" is the
// prior-14-day baseline the score diffs against; "burnout" is the recent 14.
function computeBurnoutPhaseLogRow(rand, { phase }) {
  const healthy = phase === "healthy";
  return {
    codingHours: round(healthy ? 3.2 + rand() * 1.6 : 6.8 + rand() * 2.2),
    sleepHours: round(healthy ? 7.0 + rand() * 1.0 : 4.3 + rand() * 1.0),
    coffeeIntake: Math.round(healthy ? 1 + rand() * 2 : 4 + rand() * 3),
    aiToolUsageMinutes: Math.round(healthy ? 30 + rand() * 60 : 80 + rand() * 120),
    problemsSolved: Math.round(healthy ? 2 + rand() * 3 : rand() * 2),
    taskDifficulty: Math.round(healthy ? 1 + rand() * 2 : 4 + rand()),
    experienceLevel: 4,
    programmingScore: Math.round(healthy ? 6 + rand() * 3 : 3 + rand() * 3),
  };
}

function computeBurnoutPhaseGithubRow(rand, { isWeekend, phase }) {
  const healthy = phase === "healthy";
  const commits = healthy
    ? Math.round((isWeekend ? 2 : 4) + rand() * (isWeekend ? 4 : 7))
    : rand() < 0.4
      ? 0
      : Math.round(1 + rand() * 2);

  const buckets = { night: 0, morning: 0, afternoon: 0, evening: 0 };
  const bucketNames = ["night", "morning", "afternoon", "evening"];
  // Healthy phase barely touches "night"; burnout phase leans heavily on it —
  // this is the exact signal burnout.js's "late-night share" component reads.
  const weights = healthy ? [0.02, 0.28, 0.4, 0.3] : [0.55, 0.1, 0.15, 0.2];
  for (let i = 0; i < commits; i++) {
    const r = rand();
    let acc = 0;
    let chosen = bucketNames[bucketNames.length - 1];
    for (let b = 0; b < bucketNames.length; b++) {
      acc += weights[b];
      if (r <= acc) {
        chosen = bucketNames[b];
        break;
      }
    }
    buckets[chosen]++;
  }

  const additionsRaw = commits === 0 ? 0 : Math.round(commits * (30 + rand() * 150));
  const deletionsRaw = Math.round(additionsRaw * (0.15 + rand() * 0.3));
  const filesExcluded = commits === 0 ? 0 : Math.round(rand() * commits * 0.4);
  const additions = Math.round(additionsRaw * 0.85);
  const deletions = Math.round(deletionsRaw * 0.85);
  const filesChanged = commits === 0 ? 0 : Math.max(1, Math.round(commits * (1.2 + rand() * 2)));

  return {
    commits,
    pullRequestsOpened: healthy && rand() < 0.2 ? 1 : 0,
    issuesOpened: rand() < 0.08 ? 1 : 0,
    reviews: healthy && rand() < 0.15 ? 1 : 0,
    additions,
    deletions,
    additionsRaw,
    deletionsRaw,
    filesChanged,
    filesExcluded,
    reposTouched: commits === 0 ? 0 : 1,
    commitsByBucket: buckets,
    detailLevel: "detailed",
  };
}

// Fills a 30-day window with a deliberate two-phase pattern — a healthy
// prior 14 days, then a sharply worse recent 14 days — so
// burnout.getBurnoutRisk reads as "high" for this account. Same
// never-overwrite-real guarantee as seedDemoDataForUser.
//
//   npx convex run seedAdmin:seedBurnoutScenarioForUser '{"userId":"...","days":30}'
export const seedBurnoutScenarioForUser = internalMutation({
  args: {
    userId: v.id("users"),
    days: v.optional(v.number()),
    seed: v.optional(v.number()),
  },
  handler: async (ctx, { userId, days = 30, seed = 7 }) => {
    requireSeedingEnabled();

    const user = await ctx.db.get(userId);
    if (!user) throw new ConvexError(`No user with id ${userId}`);

    const span = Math.min(Math.max(Math.floor(days), 1), 365);
    const endDate = new Date().toISOString().slice(0, 10);
    const startDate = shiftDateString(endDate, -(span - 1));
    const burnoutStart = shiftDateString(endDate, -(BURNOUT_WINDOW_DAYS - 1));

    const githubRand = mulberry32(seed);
    const logRand = mulberry32(seed + 1);

    let githubWritten = 0;
    let githubSkippedReal = 0;
    let logsWritten = 0;
    let logsSkippedReal = 0;

    for (const date of dateRange(startDate, endDate)) {
      const phase = date >= burnoutStart ? "burnout" : "healthy";
      const isWeekend = isWeekendDate(date);

      const existingGh = await ctx.db
        .query("githubDaily")
        .withIndex("by_user_and_date", (q) => q.eq("userId", userId).eq("date", date))
        .unique();
      if (existingGh && existingGh.isSeeded !== true) {
        githubSkippedReal++;
      } else {
        const row = {
          ...computeBurnoutPhaseGithubRow(githubRand, { isWeekend, phase }),
          isSeeded: true,
          fetchedAt: Date.now(),
        };
        if (existingGh) {
          await ctx.db.patch(existingGh._id, row);
        } else {
          await ctx.db.insert("githubDaily", { userId, date, ...row });
        }
        githubWritten++;
      }

      const existingLog = await ctx.db
        .query("dailyLogs")
        .withIndex("by_user_and_date", (q) => q.eq("userId", userId).eq("date", date))
        .unique();
      if (existingLog && existingLog.isSeeded !== true) {
        logsSkippedReal++;
      } else {
        const row = {
          ...computeBurnoutPhaseLogRow(logRand, { phase }),
          isSeeded: true,
          updatedAt: Date.now(),
        };
        if (existingLog) {
          await ctx.db.patch(existingLog._id, row);
        } else {
          await ctx.db.insert("dailyLogs", { userId, date, ...row });
        }
        logsWritten++;
      }
    }

    return {
      startDate,
      endDate,
      burnoutWindowStart: burnoutStart,
      github: { written: githubWritten, skippedReal: githubSkippedReal },
      dailyLogs: { written: logsWritten, skippedReal: logsSkippedReal },
    };
  },
});

export const seedDemoDataForUser = internalMutation({
  args: {
    userId: v.id("users"),
    days: v.optional(v.number()),
    seed: v.optional(v.number()),
  },
  handler: async (ctx, { userId, days = 30, seed = 42 }) => {
    requireSeedingEnabled();

    const user = await ctx.db.get(userId);
    if (!user) throw new ConvexError(`No user with id ${userId}`);

    const span = Math.min(Math.max(Math.floor(days), 1), 365);
    const endDate = new Date().toISOString().slice(0, 10);
    const startDate = shiftDateString(endDate, -(span - 1));

    const githubRand = mulberry32(seed);
    const logRand = mulberry32(seed + 1);

    let githubWritten = 0;
    let githubSkippedReal = 0;
    const githubByDate = new Map();

    for (const date of dateRange(startDate, endDate)) {
      const existing = await ctx.db
        .query("githubDaily")
        .withIndex("by_user_and_date", (q) => q.eq("userId", userId).eq("date", date))
        .unique();

      if (existing && existing.isSeeded !== true) {
        githubSkippedReal++;
        githubByDate.set(date, existing);
        continue;
      }

      const row = computeSeedGithubRow(githubRand, { isWeekend: isWeekendDate(date) });
      const fullRow = { ...row, isSeeded: true, fetchedAt: Date.now() };

      if (existing) {
        await ctx.db.patch(existing._id, fullRow);
      } else {
        await ctx.db.insert("githubDaily", { userId, date, ...fullRow });
      }
      githubByDate.set(date, fullRow);
      githubWritten++;
    }

    const maxCommits = Math.max(1, ...[...githubByDate.values()].map((r) => r.commits ?? 0));

    let logsWritten = 0;
    let logsSkippedReal = 0;

    for (const date of dateRange(startDate, endDate)) {
      const existing = await ctx.db
        .query("dailyLogs")
        .withIndex("by_user_and_date", (q) => q.eq("userId", userId).eq("date", date))
        .unique();

      if (existing && existing.isSeeded !== true) {
        logsSkippedReal++;
        continue;
      }

      const commits = githubByDate.get(date)?.commits ?? 0;
      const row = {
        ...computeSeedLogRow(logRand, { isWeekend: isWeekendDate(date), commits, maxCommits }),
        isSeeded: true,
        updatedAt: Date.now(),
      };

      if (existing) {
        await ctx.db.patch(existing._id, row);
      } else {
        await ctx.db.insert("dailyLogs", { userId, date, ...row });
      }
      logsWritten++;
    }

    const leetcodeRand = mulberry32(seed + 2);
    const leetcode = await seedLeetcodeRows(ctx, userId, {
      startDate,
      endDate,
      rand: leetcodeRand,
    });

    return {
      startDate,
      endDate,
      github: { written: githubWritten, skippedReal: githubSkippedReal },
      dailyLogs: { written: logsWritten, skippedReal: logsSkippedReal },
      leetcode,
    };
  },
});

const DEMO_SYNC_MESSAGE = "Complete demo seed (generated data)";

async function seedWakatimeRows(ctx, userId, { startDate, endDate, seed }) {
  const rand = mulberry32(seed);
  let written = 0;
  let skippedReal = 0;

  for (const date of dateRange(startDate, endDate)) {
    const existing = await ctx.db
      .query("wakatimeDaily")
      .withIndex("by_user_and_date", (q) => q.eq("userId", userId).eq("date", date))
      .unique();

    if (existing && existing.isSeeded !== true) {
      skippedReal++;
      continue;
    }

    const codingSeconds = Math.round((2.2 + rand() * 4.4) * 3600);
    const typescript = Math.round(codingSeconds * (0.35 + rand() * 0.2));
    const python = Math.round(codingSeconds * (0.16 + rand() * 0.14));
    const remaining = codingSeconds - typescript - python;
    const row = {
      date,
      codingSeconds,
      languages: [
        { name: "TypeScript", seconds: typescript },
        { name: "Python", seconds: python },
        { name: "CSS", seconds: Math.round(remaining * 0.22) },
        { name: "SQL", seconds: Math.round(remaining * 0.12) },
        { name: "Markdown", seconds: Math.max(0, remaining - Math.round(remaining * 0.34)) },
      ],
      projects: [
        { name: "devhabit", seconds: Math.round(codingSeconds * 0.62) },
        { name: "api-lab", seconds: Math.round(codingSeconds * 0.23) },
        {
          name: "docs-and-learning",
          seconds: Math.max(0, codingSeconds - Math.round(codingSeconds * 0.85)),
        },
      ],
      longestSessionMinutes: Math.round(35 + rand() * 110),
      fetchedAt: Date.now(),
      isSeeded: true,
    };

    if (existing) await ctx.db.patch(existing._id, row);
    else await ctx.db.insert("wakatimeDaily", { userId, ...row });
    written++;
  }

  return { written, skippedReal };
}

async function seedRepoProfile(ctx, userId, seed) {
  const now = Date.now();
  const repos = [
    {
      fullName: "demo-developer/devhabit",
      description: "Developer habit analytics dashboard",
      primaryLanguage: "TypeScript",
      topics: ["react", "convex", "analytics", "developer-tools"],
      stars: 28,
      isFork: false,
      isPrivate: false,
    },
    {
      fullName: "demo-developer/api-lab",
      description: "Small experiments in APIs and data pipelines",
      primaryLanguage: "Python",
      topics: ["python", "api", "experiments"],
      stars: 11,
      isFork: false,
      isPrivate: false,
    },
    {
      fullName: "demo-developer/ui-playground",
      description: "Reusable interface patterns and accessibility notes",
      primaryLanguage: "CSS",
      topics: ["ui", "accessibility", "design-system"],
      stars: 7,
      isFork: false,
      isPrivate: true,
    },
    {
      fullName: "demo-developer/convex-starter",
      description: "A starter project used for experiments",
      primaryLanguage: "TypeScript",
      topics: ["convex", "starter"],
      stars: 3,
      isFork: true,
      isPrivate: false,
    },
  ];

  let written = 0;
  for (const repo of repos) {
    const existing = await ctx.db
      .query("githubRepos")
      .withIndex("by_user_and_name", (q) => q.eq("userId", userId).eq("fullName", repo.fullName))
      .unique();
    if (existing && existing.isSeeded !== true) continue;

    const row = {
      ...repo,
      pushedAt: new Date(now - (written + 1) * 86400000 * 5).toISOString(),
      createdAt: new Date(now - (written + 3) * 86400000 * 60).toISOString(),
      fetchedAt: now,
      isSeeded: true,
    };
    if (existing) await ctx.db.patch(existing._id, row);
    else await ctx.db.insert("githubRepos", { userId, ...row });
    written++;
  }
  return { written };
}

async function seedBurnoutHistoryRows(ctx, userId, { startDate, endDate }) {
  const dates = [...dateRange(startDate, endDate)];
  let written = 0;
  for (let i = 0; i < dates.length; i++) {
    const progress = dates.length <= 1 ? 1 : i / (dates.length - 1);
    const score = Math.round(22 + progress * 38);
    const row = {
      date: dates[i],
      score,
      level: score >= 55 ? "high" : score >= 35 ? "moderate" : "low",
      sampleSize: Math.min(28, i + 1),
      ranAt: Date.now(),
      isSeeded: true,
    };
    const existing = await ctx.db
      .query("burnoutHistory")
      .withIndex("by_user_and_date", (q) => q.eq("userId", userId).eq("date", dates[i]))
      .unique();
    if (existing && existing.isSeeded !== true) continue;
    if (existing) await ctx.db.patch(existing._id, row);
    else await ctx.db.insert("burnoutHistory", { userId, ...row });
    written++;
  }
  return { written };
}

async function seedSyncHistory(ctx, userId, { startDate, endDate, days }) {
  const existing = await ctx.db
    .query("syncRuns")
    .withIndex("by_user", (q) => q.eq("userId", userId))
    .filter((q) => q.eq(q.field("isSeeded"), true))
    .collect();
  if (existing.length > 0) return { written: 0 };

  const kinds = ["calendar", "detailed", "wakatime", "repos", "leetcode"];
  for (const kind of kinds) {
    await ctx.db.insert("syncRuns", {
      userId,
      kind,
      startDate,
      endDate,
      daysWritten: kind === "repos" ? 4 : days,
      status: "ok",
      message: DEMO_SYNC_MESSAGE,
      ranAt: Date.now(),
      isSeeded: true,
    });
  }
  return { written: kinds.length };
}

async function seedDemoTeam(ctx, userId) {
  const teams = await ctx.db
    .query("teams")
    .withIndex("by_owner", (q) => q.eq("ownerId", userId))
    .collect();
  const existing = teams.find((team) => team.name === "DevHabit Demo Team");
  if (existing) return { created: false };

  const teamId = await ctx.db.insert("teams", {
    name: "DevHabit Demo Team",
    ownerId: userId,
    githubRepoFullName: "demo-developer/devhabit",
    createdAt: Date.now(),
    isSeeded: true,
  });
  const user = await ctx.db.get(userId);
  await ctx.db.insert("teamMembers", {
    teamId,
    email: user?.email ?? "demo@example.com",
    userId,
    role: "pm",
    status: "active",
    invitedAt: Date.now(),
    joinedAt: Date.now(),
    isSeeded: true,
  });
  await ctx.db.insert("teamMembers", {
    teamId,
    email: "teammate@example.com",
    role: "member",
    status: "pending",
    inviteToken: `demo-${userId}`,
    invitedAt: Date.now(),
    isSeeded: true,
  });
  return { created: true };
}

export const seedCompleteDemoForUser = internalMutation({
  args: {
    userId: v.id("users"),
    days: v.optional(v.number()),
    seed: v.optional(v.number()),
  },
  handler: async (ctx, { userId, days = 90, seed = 42 }) => {
    requireSeedingEnabled();
    const user = await ctx.db.get(userId);
    if (!user) throw new ConvexError(`No user with id ${userId}`);

    const span = Math.min(Math.max(Math.floor(days), 14), 365);
    const endDate = new Date().toISOString().slice(0, 10);
    const startDate = shiftDateString(endDate, -(span - 1));
    const base = await ctx.runMutation(internal.seedAdmin.seedDemoDataForUser, {
      userId,
      days: span,
      seed,
    });
    const wakatime = await seedWakatimeRows(ctx, userId, { startDate, endDate, seed: seed + 3 });
    const repos = await seedRepoProfile(ctx, userId, seed + 4);
    const burnoutHistory = await seedBurnoutHistoryRows(ctx, userId, { startDate, endDate });
    const syncRuns = await seedSyncHistory(ctx, userId, { startDate, endDate, days: span });
    const team = await seedDemoTeam(ctx, userId);

    if (!user.leetcodeUsername) await ctx.db.patch(userId, { leetcodeUsername: "demo-solver" });

    return { ...base, wakatime, repos, burnoutHistory, syncRuns, team };
  },
});

// Debug-only: check a computed score without needing an authenticated
// session. Read-only, takes userId explicitly like every other admin helper.
export const debugBurnoutRisk = internalQuery({
  args: { userId: v.id("users") },
  handler: async (ctx, { userId }) => computeBurnoutRisk(ctx, userId),
});
