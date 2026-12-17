// Isolated UI-test adapter. Mock check-in writes use browser storage only.
// Aliased by ui-audit.config ONLY, never by the app or real Convex backend.
import { useSyncExternalStore } from "react";
import { getFunctionName } from "convex/server";
import { FIELDS } from "../../src/lib/fields.ts";
const today = new Date().toISOString().slice(0, 10);
let cachedUserKey = "";
let cachedUser;
let revision = 0;
const listeners = new Set();
const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const snapshot = () => revision;
const notify = () => {
  revision++;
  listeners.forEach((listener) => listener());
};
const checkInKey = (teamId) => `ui-audit:check-in:${teamId}`;
const shift = (days) =>
  new Date(new Date(today).getTime() - days * 86400000).toISOString().slice(0, 10);
const rows = Array.from({ length: 180 }, (_, i) => ({
  date: shift(179 - i),
  isSeeded: true,
  hasSelfReported: i % 5 !== 0,
  hasGithub: true,
  hasWakatime: i % 3 === 0,
  hasLeetcode: false,
  githubDetailLevel: "detailed",
  codingHoursSource: "self",
  problemsSolvedSource: "self",
  commitsByBucket: null,
  ...Object.fromEntries(
    FIELDS.map((field, j) => [
      field.key,
      i % 5 === 0 && field.source === "self"
        ? null
        : field.key === "longestSessionMinutes"
          ? i % 3 === 0
            ? 60 + (i % 120)
            : null
          : field.key === "sleepHours"
            ? 7 + (i % 3) / 2
            : field.key === "codingHours"
              ? 3 + (i % 8) / 2
              : field.key === "commits"
                ? 2 + (i % 13)
                : Math.round((2 + Math.sin(i * 0.3 + j) * 2 + (i % 4)) * 10) / 10,
    ]),
  ),
}));
function queryResult(query, args = {}) {
  const name = getFunctionName(query);
  const fixture = new URLSearchParams(location.search).get("fixture");
  const data = rows.filter(
    (row) =>
      (!args.startDate || row.date >= args.startDate) &&
      (!args.endDate || row.date <= args.endDate),
  );
  if (name === "users:getCurrentUser") {
    const key = `${localStorage.getItem("ui-audit:waka-removed")}:${localStorage.getItem("ui-audit:waka-token")}:${fixture}:${localStorage.getItem("ui-audit:github-username")}`;
    if (cachedUserKey !== key) {
      cachedUserKey = key;
      cachedUser = {
        name: "Ye Thihaa",
        githubUsername: localStorage.getItem("ui-audit:github-username") ?? "Ye-Thihaa",
        timezoneOffsetMinutes: -new Date().getTimezoneOffset(),
        hasWakatime:
          localStorage.getItem("ui-audit:waka-removed") !== "1" &&
          fixture !== "health-disconnected" &&
          fixture !== "log-manual",
        wakatimeLastFour: (
          localStorage.getItem("ui-audit:waka-token") ?? "audit-placeholder"
        ).slice(-4),
        leetcodeUsername: fixture === "log-manual" ? undefined : "audit-user",
      };
    }
    return cachedUser;
  }
  if (name === "connections:getHealth") {
    if (fixture === "health-loading") return undefined;
    const saved = JSON.parse(localStorage.getItem(`ui-audit:health:${args.provider}`) ?? "null");
    const configured =
      args.provider !== "wakatime" ||
      (localStorage.getItem("ui-audit:waka-removed") !== "1" && fixture !== "health-disconnected");
    if (!configured)
      return {
        provider: args.provider,
        configured: false,
        outcome: null,
        checkedAt: null,
        lastSuccessAt: null,
        errorCode: null,
        facts: null,
      };
    if (saved) return saved;
    const base = {
      provider: args.provider,
      configured: true,
      outcome: null,
      checkedAt: null,
      lastSuccessAt: null,
      errorCode: null,
      facts: null,
    };
    if (
      fixture === "health-saved" ||
      (args.provider === "wakatime" && !fixture?.startsWith("health-"))
    )
      return base;
    return {
      ...base,
      outcome: fixture === "health-error" ? "error" : "success",
      checkedAt: Date.now(),
      lastSuccessAt: Date.now() - 60000,
      errorCode: fixture === "health-error" ? "credentials" : null,
      facts: {
        startDate: shift(6),
        endDate: today,
        records: 7,
        activity:
          fixture === "health-empty"
            ? 0
            : args.provider === "wakatime"
              ? 89
              : args.provider === "leetcode"
                ? null
                : 42,
        unit:
          args.provider === "wakatime"
            ? "seconds"
            : args.provider === "github"
              ? "contributions"
              : "problems",
        partial: fixture === "health-partial",
      },
    };
  }
  if (name === "analytics:getDataset") return data;
  if (name === "githubCollaborators:getStatus") {
    const enabled = JSON.parse(
      localStorage.getItem("ui-audit:collaborator-auto") ??
        (fixture === "legacy-team" ? "null" : "true"),
    );
    return {
      enabled,
      lastSyncedAt: Number(
        localStorage.getItem("ui-audit:collaborator-synced") || Date.now() - 60000,
      ),
      error:
        fixture === "collaborator-error"
          ? "GitHub collaborator sync failed (HTTP 403). The existing roster was kept."
          : null,
    };
  }
  if (name === "teams:getTeamRoster")
    return [
      {
        memberId: "owner",
        email: "pm@example.com",
        role: "pm",
        status: "active",
        source: "manual",
        githubLogin: "Ye-Thihaa",
        githubAvatarUrl: null,
      },
      {
        memberId: "member",
        email: "member@example.com",
        role: "member",
        status: "active",
        source: "github",
        githubLogin: "Khant919",
        githubAvatarUrl: null,
      },
      {
        memberId: "waiting",
        email: "",
        role: "member",
        status: "pending",
        source: "github",
        githubLogin: "thin-thu",
        githubAvatarUrl: null,
      },
      {
        memberId: "manual",
        email: "invited@example.com",
        role: "member",
        status: "pending",
        source: "manual",
        githubLogin: null,
        githubAvatarUrl: null,
      },
    ];
  if (name === "teams:getTeamOverview")
    return {
      windowDays: 7,
      repoShortName: "DevHabit",
      members: [
        {
          email: "pm@example.com",
          githubLogin: "Ye-Thihaa",
          commits: 20,
          codingHours: 2.5,
          hasMeasuredTime: true,
          codingHoursScope: "repo",
          reviews: 2,
          daysActive: 7,
          burnoutLevel: null,
        },
      ],
    };
  if (name === "teams:getMyTeams")
    return fixture === "personal"
      ? []
      : [
          {
            teamId: "audit-team",
            name: "DevHabit team",
            role: fixture === "member" ? "member" : "pm",
            githubRepoFullName: "Ye-Thihaa/DevHabit",
          },
        ];
  if (name === "checkIns:getTeamUpdates") {
    if (fixture === "checkins-loading") return undefined;
    const own = JSON.parse(localStorage.getItem(checkInKey(args.teamId)) ?? "null");
    const entries =
      fixture === "checkins-empty"
        ? []
        : [
            {
              userId: "audit-builder",
              name: "Thin Thu Win Aung",
              image: null,
              workingOn: "Login page",
              blockedBy: "Waiting for test credentials",
              needHelp: "Mobile testing",
              updatedAt: Date.now() - 3600000,
              isOwn: false,
            },
            {
              userId: "audit-old",
              name: "Khant Lin Htoo",
              image: null,
              workingOn: "Old task",
              blockedBy: "Old blocker",
              needHelp: "",
              updatedAt: Date.now() - 9 * 86400000,
              isOwn: false,
            },
          ];
    if (own) entries.unshift(own);
    return { teamName: "DevHabit team", memberCount: 5, entries };
  }
  if (name === "home:getWeeklyActivity") {
    const count = args.teamId ? 5 : 1;
    const blank = fixture === "empty";
    const partial = fixture === "partial";
    const zero = fixture === "zero";
    const makeWeek = (offset) => {
      const days = Array.from({ length: 7 }, (_, i) => {
        const missing = blank || (partial && i < 3);
        return {
          date: shift(offset + 6 - i),
          commits: missing ? null : zero ? 0 : count * (i + 2),
          pullRequestsOpened: missing ? null : zero ? 0 : count,
          reviews: missing ? null : zero ? 0 : count * 2,
          observedMembers: missing ? 0 : count,
        };
      });
      return {
        days,
        observedRecords: blank ? 0 : (partial ? 4 : 7) * count,
        seededRecords: fixture === "seeded" ? count : 0,
        migratedRecords: 0,
        membersWithData: blank ? 0 : count,
      };
    };
    return {
      scope: args.teamId ? "team" : "personal",
      name: args.teamId ? "DevHabit team" : "Your activity",
      repoFullName: args.teamId ? "Ye-Thihaa/DevHabit" : null,
      startDate: shift(6),
      endDate: today,
      memberCount: count,
      latestFetchedAt: blank ? null : Date.now(),
      current: makeWeek(0),
      previous: makeWeek(7),
    };
  }
  if (name === "analytics:getRollingAverages")
    return data.map((row) => ({ date: row.date, averages: row, sampleSize: 7, raw: row }));
  if (name === "analytics:getSummaryStats")
    return { codingHours: 31.5, commits: 47, avgSleep: 7.2, daysLogged: 6, seededDays: 7 };
  if (name === "analytics:getDataQuality") {
    const calendarDays = args.startDate
      ? Math.round((new Date(args.endDate) - new Date(args.startDate)) / 86400000) + 1
      : 180;
    return {
      timezoneOffsetMinutes: 390,
      totalDays: data.length,
      calendarDays,
      firstDate: args.startDate ?? shift(179),
      lastDate: args.endDate ?? today,
      coverage: {
        both: data.filter((r) => r.hasSelfReported).length,
        selfOnly: 0,
        githubOnly: data.filter((r) => !r.hasSelfReported).length,
        missing: Math.max(0, calendarDays - data.length),
      },
      seededDays: data.length,
      longestGap: 1,
      githubDetail: { calendar: 0, detailed: data.length, migrated: 0 },
      lineFiltering: {
        additions: 3829,
        additionsRaw: 48450,
        deletions: 1200,
        deletionsRaw: 22000,
        filesChanged: 88,
        filesExcluded: 120,
        excludedShare: 0.92,
      },
      fieldCompleteness: FIELDS.map((f) => ({
        ...f,
        present: data.filter((r) => typeof r[f.key] === "number").length,
        completeness: data.filter((r) => typeof r[f.key] === "number").length / calendarDays,
      })),
      outliers: Array.from({ length: 6 }, (_, i) => ({
        date: shift(i * 3),
        key: "sleepHours",
        label: "Sleep hours",
        value: 15 + i,
        reason: "above plausible range",
        bound: 14,
      })),
      syncRuns: [
        {
          kind: "calendar",
          startDate: shift(89),
          endDate: today,
          daysWritten: 90,
          status: "ok",
          ranAt: Date.now(),
          message: null,
        },
      ],
    };
  }
  if (name === "analytics:getDescriptiveStats")
    return {
      totalDays: data.length,
      rows: FIELDS.map((f) => ({
        ...f,
        n: data.length,
        mean: 4,
        sd: 1,
        min: 0,
        q1: 2,
        median: 4,
        q3: 5,
        max: 8,
        missingDays: 0,
      })),
    };
  if (name === "burnout:getBurnoutRisk")
    return { score: null, reason: "insufficient-data", minDays: 7, sampleSize: 4 };
  if (name === "analytics:getTodaySnapshot") return null;
  if (name === "dailyLogs:getLogForDate")
    return JSON.parse(localStorage.getItem(`ui-audit:daily-log:${args.date}`) ?? "null");
  if (name === "achievements:getAchievements")
    return { earnedCount: 0, totalCount: 0, achievements: [] };
  if (name === "burnoutHistory:getBurnoutHistory") return [];
  if (name === "seed:isSeedingEnabled") return false;
  return undefined;
}
export function useQuery(query, args) {
  useSyncExternalStore(subscribe, snapshot, () => 0);
  if (args === "skip") return undefined;
  const state = new URLSearchParams(location.search).get("fixture");
  if (state === "loading" && !getFunctionName(query).startsWith("users:")) return undefined;
  const result = queryResult(query, args);
  if (state === "empty") {
    if (getFunctionName(query) === "analytics:getDataQuality")
      return { ...result, totalDays: 0, seededDays: 0, fieldCompleteness: [], outliers: [] };
    if (Array.isArray(result)) return [];
  }
  return result;
}
const readonly = async () => {
  throw new Error("Audit harness is read-only");
};
export const useMutation = (query) => async (args) => {
  const name = getFunctionName(query);
  if (name === "dailyLogs:saveDailyLog") {
    const key = `ui-audit:daily-log:${args.date}`;
    const created = localStorage.getItem(key) === null;
    localStorage.setItem(key, JSON.stringify({ ...args, _id: "audit-log", isSeeded: false }));
    notify();
    return { logId: "audit-log", created };
  }
  if (name === "users:setGithubUsername") {
    localStorage.setItem("ui-audit:github-username", args.githubUsername);
    localStorage.setItem(
      "ui-audit:health:github",
      JSON.stringify({
        provider: "github",
        configured: true,
        outcome: null,
        checkedAt: null,
        lastSuccessAt: null,
        errorCode: null,
        facts: null,
      }),
    );
    notify();
    return null;
  }
  if (name === "users:setWakatimeApiKey" || name === "users:clearWakatimeApiKey") {
    localStorage.setItem("ui-audit:waka-removed", name === "users:clearWakatimeApiKey" ? "1" : "0");
    if (args.wakatimeApiKey)
      localStorage.setItem("ui-audit:waka-token", args.wakatimeApiKey.slice(-4));
    else localStorage.removeItem("ui-audit:waka-token");
    localStorage.setItem(
      "ui-audit:health:wakatime",
      JSON.stringify({
        provider: "wakatime",
        configured: name !== "users:clearWakatimeApiKey",
        outcome: null,
        checkedAt: null,
        lastSuccessAt: null,
        errorCode: null,
        facts: null,
      }),
    );
    notify();
    return null;
  }
  if (name === "githubCollaborators:claimMine") return 0;
  if (name === "githubCollaborators:setAutoSync") {
    localStorage.setItem("ui-audit:collaborator-auto", JSON.stringify(args.enabled));
    notify();
    return null;
  }
  if (name !== "checkIns:save" && name !== "checkIns:removeMine") return readonly();
  if (new URLSearchParams(location.search).get("fixture") === "save-error")
    throw new Error("Mock network error");
  if (name === "checkIns:save") {
    localStorage.setItem(
      checkInKey(args.teamId),
      JSON.stringify({
        userId: "audit-self",
        name: "Ye Thihaa",
        image: null,
        isOwn: true,
        workingOn: args.workingOn.trim(),
        blockedBy: args.blockedBy.trim(),
        needHelp: args.needHelp.trim(),
        updatedAt: Date.now(),
      }),
    );
  } else localStorage.removeItem(checkInKey(args.teamId));
  notify();
  return null;
};
export const useAction = (query) => async () => {
  const name = getFunctionName(query);
  const provider =
    name === "wakatime:syncRecent"
      ? "wakatime"
      : name === "leetcode:syncNow"
        ? "leetcode"
        : name === "github:backfillCalendar" || name === "github:syncCommitDetail"
          ? "github"
          : null;
  if (provider) {
    const failure = new URLSearchParams(location.search).get("fixture") === "health-error";
    const facts = {
      startDate: shift(6),
      endDate: today,
      records: 7,
      activity: provider === "wakatime" ? 89 : provider === "github" ? 42 : null,
      unit:
        provider === "wakatime" ? "seconds" : provider === "github" ? "contributions" : "problems",
      partial: false,
    };
    localStorage.setItem(
      `ui-audit:health:${provider}`,
      JSON.stringify({
        provider,
        configured: true,
        outcome: failure ? "error" : "success",
        checkedAt: Date.now(),
        lastSuccessAt: failure ? null : Date.now(),
        errorCode: failure ? "credentials" : null,
        facts: failure ? null : facts,
      }),
    );
    notify();
    if (failure) throw new Error("Mock credentials rejected");
    return {
      startDate: facts.startDate,
      endDate: facts.endDate,
      daysWritten: 7,
      totalCodingHours: 89 / 3600,
      totalCommits: 42,
      activeDays: 7,
      commitsInspected: 42,
      truncated: false,
      date: today,
      totalSolved: 42,
    };
  }
  if (getFunctionName(query) !== "githubCollaborators:sync") return readonly();
  if (new URLSearchParams(location.search).get("fixture") === "collaborator-error")
    throw new Error("Mock GitHub denied access");
  localStorage.setItem("ui-audit:collaborator-synced", String(Date.now()));
  notify();
  return { added: 1, linked: 1, waiting: 1, removed: 0, applied: true };
};
export const useConvex = () => ({ query: async (query, args) => queryResult(query, args) });
export const useConvexAuth = () => ({ isLoading: false, isAuthenticated: true });
export const useAuthActions = () => ({ signOut: readonly, signIn: readonly });
