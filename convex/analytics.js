import { query } from "./_generated/server";
import { v, ConvexError } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import { localDay } from "./lib/localDay";
import { ALL_FIELDS, FIELD_BY_KEY, SELF_FIELDS, isKnownField } from "./lib/fields.js";
import {
  dateRange,
  daysBetween,
  describe,
  mean,
  pearson,
  shiftDateString,
  stdDev,
} from "./lib/stats.js";
// Correlations below this many pairs are not reported at all — three points can
// produce r = 0.99 from noise. See lib/thresholds.js for the reasoning.
import { MIN_PAIRS_FOR_CORRELATION } from "./lib/thresholds.js";

// The derived layer. Nothing here is stored — every query joins the
// self-reported table to the measured table on (userId, date) and computes from
// scratch. That costs a little on read and buys the guarantee that a statistic
// can never be stale relative to the rows it claims to summarise.

async function requireUserId(ctx) {
  const userId = await getAuthUserId(ctx);
  if (!userId) return null;
  return userId;
}

function checkRange(start, end) {
  for (const day of [start, end]) {
    if (day === undefined) continue;
    const time = Date.parse(day + "T00:00:00Z");
    if (!Number.isFinite(time) || new Date(time).toISOString().slice(0, 10) !== day)
      throw new ConvexError("Expected a calendar date in YYYY-MM-DD format");
  }
  if (start && end && start > end)
    throw new ConvexError("Start date must be on or before end date");
}

function calendarLength(first, last) {
  return first && last ? daysBetween(first, last) + 1 : 0;
}

// Filter each source independently so a synthetic measurement cannot override
// real data on a mixed date, and real measurements survive a synthetic log.
export async function buildDataset(ctx, userId, startDate, endDate, { includeSeeded = true } = {}) {
  checkRange(startDate, endDate);
  const read = (table) =>
    ctx.db
      .query(table)
      .withIndex("by_user_and_date", (q) => {
        let bounds = q.eq("userId", userId);
        if (startDate !== undefined) bounds = bounds.gte("date", startDate);
        if (endDate !== undefined) bounds = bounds.lte("date", endDate);
        return bounds;
      })
      .collect();
  const [logs, github, wakatime, burnout, leetcode] = await Promise.all([
    read("dailyLogs"),
    read("githubDaily"),
    read("wakatimeDaily"),
    read("burnoutHistory"),
    read("leetcodeDaily"),
  ]);

  const byDate = (rows) =>
    new Map(rows.filter((row) => includeSeeded || !row.isSeeded).map((row) => [row.date, row]));
  const logByDate = byDate(logs);
  const ghByDate = byDate(github);
  const wtByDate = byDate(wakatime);
  const bhByDate = byDate(burnout);
  const lcByDate = byDate(leetcode);
  const cleanDelta = (lc) => lc?.daysSincePrevious === 1 && typeof lc.solvedToday === "number";

  // burnoutHistory isn't part of the union that defines which dates get a
  // row — it only ever has a row for a date that already has other data
  // (the snapshot requires MIN_DAYS_FOR_BURNOUT recent logged days to exist
  // at all), so it just rides along on dates the other sources already
  // produced.
  const days = new Set([...logByDate.keys(), ...ghByDate.keys(), ...wtByDate.keys()]);
  for (const [date, lc] of lcByDate) if (cleanDelta(lc)) days.add(date);
  const dates = [...days].sort();

  return dates.map((date) => {
    const log = logByDate.get(date);
    const gh = ghByDate.get(date);
    const wt = wtByDate.get(date);
    const bh = bhByDate.get(date);
    const lc = lcByDate.get(date);
    const row = { date };

    for (const key of SELF_FIELDS) {
      row[key] = log ? log[key] : null;
    }
    row.commits = gh ? gh.commits : null;
    row.pullRequestsOpened = gh ? gh.pullRequestsOpened : null;
    row.issuesOpened = gh ? gh.issuesOpened : null;
    row.reviews = gh ? gh.reviews : null;
    // additions/deletions are the cleaned figures — generated files removed.
    // The raw pair rides along for the data-quality view only; it is not an
    // analysable field, because it mostly measures lockfile churn.
    row.additions = gh?.additions ?? null;
    row.deletions = gh?.deletions ?? null;
    row.additionsRaw = gh?.additionsRaw ?? null;
    row.deletionsRaw = gh?.deletionsRaw ?? null;
    row.filesChanged = gh?.filesChanged ?? null;
    row.filesExcluded = gh?.filesExcluded ?? null;
    row.reposTouched = gh?.reposTouched ?? null;
    row.nightCommits = gh?.commitsByBucket?.night ?? null;
    row.commitsByBucket = gh?.commitsByBucket ?? null;
    row.longestSessionMinutes = wt?.longestSessionMinutes ?? null;
    row.burnoutScore = bh?.score ?? null;

    // WakaTime's measured hours supersede the self-reported figure — it's
    // the more objective source for the same quantity, and the daily-log
    // form stops collecting it at all once a user connects WakaTime. But
    // WakaTime's summaries endpoint returns codingSeconds: 0 for every day
    // in the requested range, including days before the plugin was even
    // installed — it cannot distinguish "genuinely didn't code" from "wasn't
    // tracked yet". So a zero is treated as "no measurement" and falls back
    // to self-reported, rather than confidently zeroing out real history.
    row.codingHoursSource = wt && wt.codingSeconds > 0 ? "wakatime" : log ? "self" : null;
    if (row.codingHoursSource === "wakatime") {
      row.codingHours = wt.codingSeconds / 3600;
    }

    // Same supersede-with-a-caveat shape as codingHours above, except the
    // caveat here is structural rather than a sentinel value: LeetCode has no
    // per-day history, so a day's figure only exists when that day's snapshot
    // differenced cleanly against the one immediately before it
    // (daysSincePrevious === 1). A multi-day gap's delta describes several
    // days at once and cannot be attributed to this one, so it is left as a
    // miss and self-reported takes over — exactly like a WakaTime zero.
    const leetcodeIsClean = cleanDelta(lc);
    row.problemsSolvedSource = leetcodeIsClean ? "leetcode" : log ? "self" : null;
    if (row.problemsSolvedSource === "leetcode") {
      row.problemsSolved = lc.solvedToday;
    }

    row.hasSelfReported = Boolean(log);
    row.hasGithub = Boolean(gh);
    row.hasWakatime = Boolean(wt);
    row.hasLeetcode = Boolean(lc);
    row.seededSources = {
      self: log?.isSeeded === true,
      github: gh?.isSeeded === true,
      wakatime: wt?.isSeeded === true,
      leetcode: leetcodeIsClean && lc.isSeeded === true,
      burnout: bh?.isSeeded === true,
    };
    row.isSeeded = Object.values(row.seededSources).some(Boolean);
    row.githubDetailLevel = gh?.detailLevel ?? null;

    return row;
  });
}

// Field definitions describe the manual fallback. A display label must
// reflect the records actually used, including mixed-source ranges.
function observedSource(data, key) {
  const fallback = FIELD_BY_KEY[key].source;
  if (!["codingHours", "problemsSolved", "commits"].includes(key)) return fallback;
  const sources = new Set();
  for (const row of data) {
    if (typeof row[key] !== "number") continue;
    const source =
      key === "commits"
        ? row.githubDetailLevel === "migrated"
          ? "self"
          : "github"
        : row[key + "Source"];
    sources.add(source);
    if (sources.size > 1) return "mixed";
  }
  return sources.values().next().value ?? fallback;
}

function columnOf(rows, key) {
  return rows.map((r) => (typeof r[key] === "number" ? r[key] : NaN));
}

// --- today ----------------------------------------------------------------

// Powers the "Today" ring on the dashboard. Deliberately excludes seed data —
// this widget's whole point is to show a brand-new user their real current
// state, and seed rows would paper over exactly the "I have no history yet"
// moment it exists to handle.
//
// The reference/target hours is the user's own trailing 30-day average once
// there's enough of one to be meaningful (5+ days); before that, a flat 4h
// is used as a neutral, non-personalized reference so the ring still means
// something on day one rather than being empty or arbitrary.
const REFERENCE_WINDOW_DAYS = 30;
const MIN_DAYS_FOR_PERSONAL_REFERENCE = 5;
const DEFAULT_REFERENCE_HOURS = 4;

export const getTodaySnapshot = query({
  // The client changes this cache key at local midnight. Server time remains authoritative.
  args: { refreshDay: v.optional(v.string()) },
  handler: async (ctx) => {
    const userId = await requireUserId(ctx);
    if (!userId) return null;

    const user = await ctx.db.get(userId);
    const today = localDay(user?.timezoneOffsetMinutes);
    const referenceStart = shiftDateString(today, -REFERENCE_WINDOW_DAYS);
    const referenceEnd = shiftDateString(today, -1);

    const [todayRows, referenceRows] = await Promise.all([
      buildDataset(ctx, userId, today, today, { includeSeeded: false }),
      buildDataset(ctx, userId, referenceStart, referenceEnd, { includeSeeded: false }),
    ]);

    const todayRow = todayRows[0] ?? null;
    const codingHours = typeof todayRow?.codingHours === "number" ? todayRow.codingHours : null;
    const source = todayRow?.codingHoursSource ?? null;

    const referenceValues = referenceRows
      .map((r) => r.codingHours)
      .filter((v) => typeof v === "number");
    const personalAverage =
      referenceValues.length >= MIN_DAYS_FOR_PERSONAL_REFERENCE ? mean(referenceValues) : null;

    // A goal the user set outranks their own average: once someone states
    // what they're aiming for, "vs. what you usually do" stops being the
    // question they're asking.
    const goalHours = user?.goals?.codingHours ?? null;

    const referenceKind =
      goalHours !== null ? "goal" : personalAverage !== null ? "average" : "default";

    return {
      date: today,
      codingHours,
      source,
      referenceHours: goalHours ?? personalAverage ?? DEFAULT_REFERENCE_HOURS,
      referenceKind,
      // Kept for callers that only care whether the number is about this
      // user rather than a flat fallback.
      referenceIsPersonal: referenceKind !== "default",
    };
  },
});

// --- dataset -------------------------------------------------------------

export const getDataset = query({
  args: {
    startDate: v.optional(v.string()),
    endDate: v.optional(v.string()),
    includeSeeded: v.optional(v.boolean()),
  },
  handler: async (ctx, { startDate, endDate, includeSeeded = true }) => {
    const userId = await requireUserId(ctx);
    if (!userId) return [];
    return await buildDataset(ctx, userId, startDate, endDate, { includeSeeded });
  },
});

// --- descriptive ---------------------------------------------------------

export const getDescriptiveStats = query({
  args: {
    startDate: v.optional(v.string()),
    endDate: v.optional(v.string()),
    includeSeeded: v.optional(v.boolean()),
  },
  handler: async (ctx, { startDate, endDate, includeSeeded = true }) => {
    const userId = await requireUserId(ctx);
    if (!userId) return { rows: [], totalDays: 0 };

    const data = await buildDataset(ctx, userId, startDate, endDate, { includeSeeded });

    const calendarDays = calendarLength(startDate ?? data[0]?.date, endDate ?? data.at(-1)?.date);
    const rows = ALL_FIELDS.map((key) => {
      const def = FIELD_BY_KEY[key];
      const stats = describe(columnOf(data, key));
      return {
        key,
        label: def.label,
        source: observedSource(data, key),
        unit: def.unit ?? null,
        ...stats,
        // Share of the range where this field has no value at all.
        missingDays: calendarDays - stats.n,
      };
    });

    return { rows, totalDays: data.length };
  },
});

// --- correlation ---------------------------------------------------------

export const getCorrelationMatrix = query({
  args: {
    startDate: v.optional(v.string()),
    endDate: v.optional(v.string()),
    includeSeeded: v.optional(v.boolean()),
  },
  handler: async (ctx, { startDate, endDate, includeSeeded = true }) => {
    const userId = await requireUserId(ctx);
    if (!userId)
      return { matrix: {}, fields: [], totalDays: 0, minPairs: MIN_PAIRS_FOR_CORRELATION };

    const data = await buildDataset(ctx, userId, startDate, endDate, { includeSeeded });
    const columns = Object.fromEntries(ALL_FIELDS.map((key) => [key, columnOf(data, key)]));

    const matrix = {};
    for (const a of ALL_FIELDS) {
      matrix[a] = {};
      for (const b of ALL_FIELDS) {
        const { r, n, p } = pearson(columns[a], columns[b]);
        // Suppress the estimate below the pair threshold but still report n, so
        // the UI can explain the blank rather than showing a misleading number.
        const underpowered = n < MIN_PAIRS_FOR_CORRELATION;
        matrix[a][b] = {
          r: underpowered ? null : r,
          n,
          p: underpowered ? null : p,
          significant: !underpowered && p !== null && p < 0.05,
          underpowered,
        };
      }
    }

    return {
      matrix,
      fields: ALL_FIELDS.map((key) => ({
        key,
        label: FIELD_BY_KEY[key].label,
        source: observedSource(data, key),
      })),
      totalDays: data.length,
      minPairs: MIN_PAIRS_FOR_CORRELATION,
    };
  },
});

// Same-day correlation misses most of what this app is trying to see: sleep
// affects the *following* day's work, not the night it happened. This shifts
// the predictor back by 1–3 days against the outcome and reports which lag, if
// any, actually carries signal.
export const getLaggedCorrelations = query({
  args: {
    predictorField: v.string(),
    outcomeField: v.string(),
    maxLag: v.optional(v.number()),
    includeSeeded: v.optional(v.boolean()),
  },
  handler: async (ctx, { predictorField, outcomeField, maxLag = 3, includeSeeded = true }) => {
    if (!isKnownField(predictorField) || !isKnownField(outcomeField)) {
      throw new ConvexError("Unknown field name");
    }

    const userId = await requireUserId(ctx);
    if (!userId) return { lags: [], predictorField, outcomeField };

    const data = await buildDataset(ctx, userId, undefined, undefined, { includeSeeded });
    const byDate = new Map(data.map((row) => [row.date, row]));

    const lags = [];
    const limit = Math.min(Math.max(Math.floor(maxLag), 0), 7);

    for (let lag = 0; lag <= limit; lag++) {
      const xs = [];
      const ys = [];
      for (const row of data) {
        const outcomeRow = byDate.get(shiftDateString(row.date, lag));
        if (!outcomeRow) continue;
        const x = row[predictorField];
        const y = outcomeRow[outcomeField];
        if (typeof x !== "number" || typeof y !== "number") continue;
        xs.push(x);
        ys.push(y);
      }

      const { r, n, p } = pearson(xs, ys);
      const underpowered = n < MIN_PAIRS_FOR_CORRELATION;
      lags.push({
        lag,
        r: underpowered ? null : r,
        n,
        p: underpowered ? null : p,
        significant: !underpowered && p !== null && p < 0.05,
        underpowered,
      });
    }

    return {
      lags,
      predictorField,
      outcomeField,
      predictorLabel: FIELD_BY_KEY[predictorField].label,
      outcomeLabel: FIELD_BY_KEY[outcomeField].label,
      // Testing several lags multiplies the chance of one crossing p < 0.05 by
      // luck; the UI shows this so a "significant" lag-2 result is read with
      // the right amount of scepticism.
      testsRun: limit + 1,
      bonferroniAlpha: 0.05 / (limit + 1),
    };
  },
});

// --- rolling / trend -----------------------------------------------------

export const getRollingAverages = query({
  args: {
    startDate: v.string(),
    endDate: v.string(),
    windowDays: v.optional(v.number()),
    includeSeeded: v.optional(v.boolean()),
  },
  handler: async (ctx, { startDate, endDate, windowDays = 7, includeSeeded = true }) => {
    const userId = await requireUserId(ctx);
    if (!userId) return [];

    checkRange(startDate, endDate);
    if (calendarLength(startDate, endDate) > 3660)
      throw new ConvexError("Select up to ten years for rolling averages");
    const window = Math.min(Math.max(Math.floor(windowDays), 2), 30);
    // Pull extra days before the range so the first day's window is complete.
    const bufferStart = shiftDateString(startDate, -(window - 1));
    const data = await buildDataset(ctx, userId, bufferStart, endDate, { includeSeeded });
    const byDate = new Map(data.map((row) => [row.date, row]));

    return dateRange(startDate, endDate).map((date) => {
      const windowStart = shiftDateString(date, -(window - 1));
      const windowRows = data.filter((r) => r.date >= windowStart && r.date <= date);

      const averages = {};
      for (const key of ALL_FIELDS) {
        const values = windowRows.map((r) => r[key]).filter((v) => typeof v === "number");
        averages[key] = values.length > 0 ? mean(values) : null;
      }

      return {
        date,
        sampleSize: windowRows.length,
        averages,
        raw: byDate.get(date) ?? null,
      };
    });
  },
});

// Points far from the recent norm, as a rolling z-score. Useful on its own and
// as the input to the "unusual day" callouts.
export const getAnomalies = query({
  args: {
    field: v.string(),
    threshold: v.optional(v.number()),
    includeSeeded: v.optional(v.boolean()),
  },
  handler: async (ctx, { field, threshold = 2, includeSeeded = true }) => {
    if (!isKnownField(field)) throw new ConvexError("Unknown field name");

    const userId = await requireUserId(ctx);
    if (!userId) return [];

    const data = await buildDataset(ctx, userId, undefined, undefined, { includeSeeded });
    const values = data.map((r) => r[field]).filter((v) => typeof v === "number");
    if (values.length < MIN_PAIRS_FOR_CORRELATION) return [];

    const m = mean(values);
    const sd = stdDev(values);
    if (sd === null || sd === 0) return [];

    return data
      .filter((r) => typeof r[field] === "number")
      .map((r) => ({ date: r.date, value: r[field], z: (r[field] - m) / sd }))
      .filter((r) => Math.abs(r.z) >= threshold)
      .sort((a, b) => Math.abs(b.z) - Math.abs(a.z));
  },
});

// --- data quality --------------------------------------------------------

// The management side of the project: how complete is this dataset, where did
// it come from, and what in it should not be trusted.
export const getDataQuality = query({
  args: {
    startDate: v.optional(v.string()),
    endDate: v.optional(v.string()),
  },
  handler: async (ctx, { startDate, endDate }) => {
    const userId = await requireUserId(ctx);
    if (!userId) return null;

    const data = await buildDataset(ctx, userId, startDate, endDate, { includeSeeded: true });

    const firstDate = startDate ?? data[0]?.date;
    const lastDate = endDate ?? data.at(-1)?.date;
    const calendarDays = calendarLength(firstDate, lastDate);
    const missing = calendarDays - data.length;
    let both = 0;
    let selfOnly = 0;
    let githubOnly = 0;
    let otherMeasured = 0;
    // The gap is specifically between daily logs. Count it without
    // materializing every date in a potentially sparse range.
    let longestGap = 0;
    let nextLogDay = firstDate;
    for (const row of data) {
      if (row.hasSelfReported) {
        if (row.hasGithub) both++;
        else selfOnly++;
        longestGap = Math.max(longestGap, daysBetween(nextLogDay, row.date));
        nextLogDay = shiftDateString(row.date, 1);
      } else if (row.hasGithub) githubOnly++;
      else otherMeasured++;
    }
    if (calendarDays) longestGap = Math.max(longestGap, calendarLength(nextLogDay, lastDate));

    const fieldCompleteness = ALL_FIELDS.map((key) => {
      const def = FIELD_BY_KEY[key];
      const present = data.filter((r) => typeof r[key] === "number").length;
      return {
        key,
        label: def.label,
        source: observedSource(data, key),
        present,
        completeness: calendarDays === 0 ? 0 : present / calendarDays,
      };
    });

    const outliers = [];
    for (const key of ALL_FIELDS) {
      const def = FIELD_BY_KEY[key];
      if (def.plausibleMax === undefined) continue;
      for (const row of data) {
        const value = row[key];
        if (typeof value !== "number") continue;
        if (value > def.plausibleMax || (def.min !== undefined && value < def.min)) {
          outliers.push({
            date: row.date,
            key,
            label: def.label,
            value,
            reason: value > def.plausibleMax ? "above plausible range" : "below allowed minimum",
            bound: value > def.plausibleMax ? def.plausibleMax : def.min,
          });
        }
      }
    }

    const githubDetail = { calendar: 0, detailed: 0, migrated: 0 };
    for (const row of data) {
      if (row.githubDetailLevel && githubDetail[row.githubDetailLevel] !== undefined) {
        githubDetail[row.githubDetailLevel]++;
      }
    }

    // How much of the raw diff volume was generated rather than written. On a
    // JS project this is routinely over 99%, which is the whole argument for
    // not using raw line counts as an output measure.
    const cleaned = data.reduce(
      (acc, row) => ({
        additions: acc.additions + (row.additions ?? 0),
        additionsRaw: acc.additionsRaw + (row.additionsRaw ?? 0),
        deletions: acc.deletions + (row.deletions ?? 0),
        deletionsRaw: acc.deletionsRaw + (row.deletionsRaw ?? 0),
        filesChanged: acc.filesChanged + (row.filesChanged ?? 0),
        filesExcluded: acc.filesExcluded + (row.filesExcluded ?? 0),
      }),
      {
        additions: 0,
        additionsRaw: 0,
        deletions: 0,
        deletionsRaw: 0,
        filesChanged: 0,
        filesExcluded: 0,
      },
    );

    const user = await ctx.db.get(userId);

    return {
      timezoneOffsetMinutes: user?.timezoneOffsetMinutes ?? null,
      lineFiltering: {
        ...cleaned,
        excludedShare:
          cleaned.additionsRaw + cleaned.deletionsRaw === 0
            ? 0
            : 1 -
              (cleaned.additions + cleaned.deletions) /
                (cleaned.additionsRaw + cleaned.deletionsRaw),
      },
      totalDays: data.length,
      calendarDays,
      firstDate,
      lastDate,
      coverage: { both, selfOnly, githubOnly, otherMeasured, missing },
      seededDays: data.filter((r) => r.isSeeded).length,
      outliers: outliers.sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 25),
      fieldCompleteness,
      githubDetail,
      longestGap,
    };
  },
});

// --- headline numbers ----------------------------------------------------

export const getSummaryStats = query({
  args: { days: v.optional(v.number()), refreshDay: v.optional(v.string()) },
  handler: async (ctx, { days = 7 }) => {
    const userId = await requireUserId(ctx);
    if (!userId) return null;

    const endDate = localDay((await ctx.db.get(userId))?.timezoneOffsetMinutes);
    const startDate = shiftDateString(endDate, -(Math.max(days, 1) - 1));
    const data = await buildDataset(ctx, userId, startDate, endDate, { includeSeeded: true });

    const sum = (key) =>
      data.reduce((acc, r) => (typeof r[key] === "number" ? acc + r[key] : acc), 0);
    const avg = (key) => {
      const values = data.map((r) => r[key]).filter((v) => typeof v === "number");
      return values.length ? mean(values) : null;
    };

    return {
      windowDays: daysBetween(startDate, endDate) + 1,
      codingHours: sum("codingHours"),
      commits: sum("commits"),
      avgSleep: avg("sleepHours"),
      daysLogged: data.filter((r) => r.hasSelfReported).length,
      daysWithGithub: data.filter((r) => r.hasGithub).length,
      seededDays: data.filter((r) => r.isSeeded).length,
    };
  },
});
