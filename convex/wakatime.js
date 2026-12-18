import { localDay } from "./lib/localDay";
import { shiftDateString } from "./lib/stats.js";
import { action, internalAction, internalMutation, internalQuery } from "./_generated/server";
import { v, ConvexError } from "convex/values";
import { internal } from "./_generated/api";
import { getAuthUserId } from "@convex-dev/auth/server";
import { withConnectionHealth } from "./lib/connectionHealth";

// Ingestion of the WakaTime layer — measured, like githubDaily, because it
// comes from an external API rather than being typed in. Pulled on demand
// via the user's own OAuth access token rather than pushed, so no new HTTP route is
// needed (see convex/http.ts).

const WAKATIME_SUMMARIES_URL = "https://wakatime.com/api/v1/users/current/summaries";
const WAKATIME_DURATIONS_URL = "https://wakatime.com/api/v1/users/current/durations";

// WakaTime's summaries endpoint is cheap per day but this still bounds a
// single sync so one click can't fan out into months of requests-in-one-call.
const MAX_WAKATIME_SYNC_DAYS = 30;

// Durations blocks separated by less than this are treated as one unbroken
// sitting — WakaTime still emits a new block across an editor idle timeout,
// project switch, etc. even when the developer never actually got up.
const SESSION_GAP_SECONDS = 15 * 60;

function authHeaders(accessToken) {
  return {
    // WakaTime API keys are write-only for editor plugins. App integrations
    // must use a personal OAuth access token as a Bearer token.
    Authorization: `Bearer ${accessToken}`,
    Accept: "application/json",
    "User-Agent": "DevHabit (github.com/Ye-Thihaa/DevHabit)",
  };
}

// Merges duration blocks into sittings and returns the longest one, in
// minutes. Blocks are wall-clock spans (time + duration, seconds since
// epoch), so this measures "how long were they sitting there coding", not
// the sum of active seconds within that span.
export function longestSessionMinutes(blocks) {
  if (!blocks || blocks.length === 0) return null;
  const sorted = [...blocks].sort((a, b) => a.time - b.time);

  let longestSpan = 0;
  let sessionStart = sorted[0].time;
  let sessionEnd = sorted[0].time + sorted[0].duration;

  for (let i = 1; i < sorted.length; i++) {
    const block = sorted[i];
    const blockEnd = block.time + block.duration;
    if (block.time - sessionEnd <= SESSION_GAP_SECONDS) {
      sessionEnd = Math.max(sessionEnd, blockEnd);
    } else {
      longestSpan = Math.max(longestSpan, sessionEnd - sessionStart);
      sessionStart = block.time;
      sessionEnd = blockEnd;
    }
  }
  longestSpan = Math.max(longestSpan, sessionEnd - sessionStart);
  return Math.round(longestSpan / 60);
}

// Best-effort: one day's session length is a nice-to-have, not worth failing
// an otherwise-successful sync over. A bad response for one date just leaves
// that date's longestSessionMinutes null.
async function fetchDurationBlocks(accessToken, date) {
  try {
    const response = await fetch(`${WAKATIME_DURATIONS_URL}?date=${date}`, {
      headers: authHeaders(accessToken),
    });
    if (!response.ok) return null;
    const contentType = response.headers.get("content-type") ?? "";
    if (!contentType.includes("application/json")) return null;
    const payload = await response.json();
    return Array.isArray(payload.data) ? payload.data : null;
  } catch {
    return null;
  }
}

export const currentCredentials = internalQuery({
  args: {},
  returns: v.object({
    userId: v.id("users"),
    accessToken: v.string(),
    timezoneOffsetMinutes: v.optional(v.number()),
    revision: v.number(),
  }),
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new ConvexError("Not signed in");

    const user = await ctx.db.get(userId);
    if (!user) throw new ConvexError("User not found");
    if (!user.wakatimeApiKey) {
      throw new ConvexError("Add a WakaTime OAuth access token before syncing");
    }
    return {
      userId,
      accessToken: user.wakatimeApiKey,
      timezoneOffsetMinutes: user.timezoneOffsetMinutes,
      revision: user.connectionRevisions?.wakatime ?? 0,
    };
  },
});

// Shared by the user-triggered action below and the cron-triggered bulk sync
// in syncAllConnectedUsers, so "click the button" and "runs automatically"
// are exactly the same code path.
async function performSync(
  ctx,
  { userId, accessToken, revision, timezoneOffsetMinutes },
  days,
  recordLog = true,
) {
  return withConnectionHealth(
    ctx,
    userId,
    "wakatime",
    async () => {
      const span = Math.min(Math.max(Math.floor(days), 1), MAX_WAKATIME_SYNC_DAYS);
      const endDate = localDay(timezoneOffsetMinutes);
      const startDate = shiftDateString(endDate, 1 - span);

      const url = `${WAKATIME_SUMMARIES_URL}?start=${startDate}&end=${endDate}`;
      let payload;
      try {
        const response = await fetch(url, { headers: authHeaders(accessToken) });
        if (!response.ok) {
          const text = await response.text();
          throw new ConvexError(`WakaTime API error (${response.status}): ${text.slice(0, 300)}`);
        }
        const contentType = response.headers.get("content-type") ?? "";
        if (!contentType.includes("application/json")) {
          const text = await response.text();
          throw new ConvexError(
            `WakaTime returned a non-JSON response (content-type: ${contentType || "unknown"}): ${text.slice(0, 300)}`,
          );
        }
        payload = await response.json();
      } catch (err) {
        const message =
          err instanceof ConvexError
            ? String(err.data)
            : `${err instanceof Error ? err.name : "Error"}: ${err instanceof Error ? err.message : String(err)}`;
        if (recordLog) {
          await ctx.runMutation(internal.wakatime.recordSyncRun, {
            userId,
            kind: "wakatime",
            startDate,
            endDate,
            daysWritten: 0,
            status: "error",
            message,
          });
        }
        throw err instanceof ConvexError ? err : new ConvexError(message);
      }

      const rows = (payload.data ?? [])
        .map((day) => ({
          date: day.range?.date ?? day.range?.start?.slice(0, 10),
          codingSeconds: Math.round(day.grand_total?.total_seconds ?? 0),
          languages: (day.languages ?? [])
            .filter((l) => l.total_seconds > 0)
            .map((l) => ({ name: l.name, seconds: Math.round(l.total_seconds) })),
          projects: (day.projects ?? [])
            .filter((p) => p.total_seconds > 0)
            .map((p) => ({ name: p.name, seconds: Math.round(p.total_seconds) })),
        }))
        .filter((row) => row.date);

      // One extra request per day to find the longest unbroken sitting that
      // day — the summaries endpoint only gives the daily total, not how it was
      // distributed across the day.
      const durationsByRow = await Promise.all(
        rows.map((row) => fetchDurationBlocks(accessToken, row.date)),
      );
      rows.forEach((row, i) => {
        row.longestSessionMinutes = longestSessionMinutes(durationsByRow[i]) ?? undefined;
      });

      const written = await ctx.runMutation(internal.wakatime.writeWakatimeDays, { userId, rows });

      if (recordLog) {
        await ctx.runMutation(internal.wakatime.recordSyncRun, {
          userId,
          kind: "wakatime",
          startDate,
          endDate,
          daysWritten: written,
          status: "ok",
        });
      }

      return {
        startDate,
        endDate,
        daysWritten: written,
        totalCodingHours: rows.reduce((sum, r) => sum + r.codingSeconds, 0) / 3600,
      };
    },
    (result) => ({
      startDate: result.startDate,
      endDate: result.endDate,
      records: result.daysWritten,
      activity: Math.round(result.totalCodingHours * 3600),
      unit: "seconds",
    }),
    { revision },
  );
}

export const syncRecent = action({
  args: {
    // How far back to pull, ending today.
    days: v.optional(v.number()),
    recordLog: v.optional(v.boolean()),
  },
  handler: async (ctx, { days = 30, recordLog = true }) => {
    const credentials = await ctx.runQuery(internal.wakatime.currentCredentials, {});
    return performSync(ctx, credentials, days, recordLog);
  },
});

// Keeps the "Today" ring (and anything else reading recent WakaTime data)
// current without the user having to remember to click Sync. Only pulls the
// last 2 days — today plus yesterday, to catch a session that rolled past
// midnight — since this runs unattended and often, unlike the user-triggered
// full 30-day sync.
const AUTO_SYNC_LOOKBACK_DAYS = 2;

export const listConnectedUserIds = internalQuery({
  args: {},
  handler: async (ctx) => {
    // Scans the whole users table — fine at this scale; would need an index
    // on wakatimeApiKey presence if the user count grows large enough for
    // this cron to matter.
    const users = await ctx.db.query("users").collect();
    return users
      .filter((u) => Boolean(u.wakatimeApiKey))
      .map((u) => ({
        userId: u._id,
        accessToken: u.wakatimeApiKey,
        timezoneOffsetMinutes: u.timezoneOffsetMinutes,
        revision: u.connectionRevisions?.wakatime ?? 0,
      }));
  },
});

export const syncAllConnectedUsers = internalAction({
  args: {},
  handler: async (ctx) => {
    const connected = await ctx.runQuery(internal.wakatime.listConnectedUserIds, {});
    for (const credentials of connected) {
      try {
        await performSync(ctx, credentials, AUTO_SYNC_LOOKBACK_DAYS);
      } catch {
        // performSync already recorded the failed run in syncRuns; one
        // user's bad key/outage shouldn't stop the rest of the batch.
      }
    }
  },
});

export const writeWakatimeDays = internalMutation({
  args: {
    userId: v.id("users"),
    rows: v.array(
      v.object({
        date: v.string(),
        codingSeconds: v.number(),
        languages: v.array(v.object({ name: v.string(), seconds: v.number() })),
        projects: v.array(v.object({ name: v.string(), seconds: v.number() })),
        longestSessionMinutes: v.optional(v.number()),
      }),
    ),
  },
  handler: async (ctx, { userId, rows }) => {
    let written = 0;
    for (const row of rows) {
      const existing = await ctx.db
        .query("wakatimeDaily")
        .withIndex("by_user_and_date", (q) => q.eq("userId", userId).eq("date", row.date))
        .unique();

      if (existing?.isSeeded) {
        await ctx.db.replace(existing._id, { userId, ...row, fetchedAt: Date.now() });
      } else if (existing) {
        await ctx.db.patch(existing._id, { ...row, fetchedAt: Date.now() });
      } else {
        await ctx.db.insert("wakatimeDaily", { userId, ...row, fetchedAt: Date.now() });
      }
      written++;
    }
    return written;
  },
});

export const recordSyncRun = internalMutation({
  args: {
    userId: v.id("users"),
    kind: v.literal("wakatime"),
    startDate: v.string(),
    endDate: v.string(),
    daysWritten: v.number(),
    status: v.union(v.literal("ok"), v.literal("error")),
    message: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await ctx.db.insert("syncRuns", { ...args, ranAt: Date.now() });
  },
});
