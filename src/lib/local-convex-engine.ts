// Local in-memory Convex-compatible engine used when VITE_CONVEX_URL is not configured.
// Mirrors the exact query/mutation/action signatures and statistical calculations
// from convex/*.js so the entire app works interactively out of the box.

import type { ConvexReactClient } from "convex/react";
import { getFunctionName, type FunctionReference } from "convex/server";
import { ConvexError } from "convex/values";

import { FIELD_BY_KEY, FIELDS, SELF_FIELDS, type FieldKey } from "./fields";
import {
  ALPHA,
  MIN_DAYS_FOR_BURNOUT,
  MIN_PAIRS_FOR_CORRELATION,
  MIN_SAMPLE_FOR_REGRESSION,
  dateRange,
  daysBetween,
  describe,
  linearRegression,
  mean,
  pearson,
  predictionMargin,
  shiftDateString,
  streaksFrom,
} from "./local-stats";

type UserDoc = {
  _id: string;
  name?: string;
  email?: string;
  image?: string;
  githubUsername?: string;
  wakatimeApiKey?: string;
  leetcodeUsername?: string;
  timezoneOffsetMinutes?: number;
  goals?: {
    codingHours?: number;
    sleepHours?: number;
    commits?: number;
  };
};

type DailyLogDoc = {
  _id: string;
  userId: string;
  date: string;
  codingHours?: number;
  sleepHours: number;
  coffeeIntake: number;
  aiToolUsageMinutes: number;
  problemsSolved?: number;
  taskDifficulty: number;
  experienceLevel: number;
  programmingScore: number;
  isSeeded?: boolean;
  updatedAt?: number;
};

type GithubDailyDoc = {
  _id: string;
  userId: string;
  date: string;
  commits: number;
  pullRequestsOpened: number;
  issuesOpened: number;
  reviews: number;
  additions?: number;
  deletions?: number;
  additionsRaw?: number;
  deletionsRaw?: number;
  filesChanged?: number;
  filesExcluded?: number;
  reposTouched?: number;
  commitsByBucket?: {
    night: number;
    morning: number;
    afternoon: number;
    evening: number;
  };
  detailLevel: "calendar" | "detailed" | "migrated";
  fetchedAt: number;
};

type WakatimeDailyDoc = {
  _id: string;
  userId: string;
  date: string;
  codingSeconds: number;
  languages?: { name: string; seconds: number }[];
  projects?: { name: string; seconds: number }[];
  longestSessionMinutes?: number;
  fetchedAt: number;
};

type BurnoutHistoryDoc = {
  _id: string;
  userId: string;
  date: string;
  score: number;
  level: "low" | "moderate" | "high";
  sampleSize: number;
  ranAt: number;
};

type GithubRepoDoc = {
  _id: string;
  userId: string;
  fullName: string;
  description?: string;
  primaryLanguage?: string;
  topics: string[];
  stars: number;
  isFork: boolean;
  isPrivate: boolean;
  pushedAt?: string;
  createdAt?: string;
  fetchedAt: number;
};

type LeetcodeDailyDoc = {
  _id: string;
  userId: string;
  date: string;
  totalSolved: number;
  easySolved: number;
  mediumSolved: number;
  hardSolved: number;
  solvedToday?: number;
  easyToday?: number;
  mediumToday?: number;
  hardToday?: number;
  daysSincePrevious?: number;
  fetchedAt: number;
};

type SyncRunDoc = {
  _id: string;
  userId: string;
  kind: "calendar" | "detailed" | "migration" | "wakatime" | "repos" | "leetcode";
  startDate: string;
  endDate: string;
  daysWritten: number;
  status: "ok" | "error";
  message?: string;
  ranAt: number;
};

export type LocalStoreState = {
  user: UserDoc;
  dailyLogs: DailyLogDoc[];
  githubDaily: GithubDailyDoc[];
  wakatimeDaily: WakatimeDailyDoc[];
  burnoutHistory: BurnoutHistoryDoc[];
  githubRepos: GithubRepoDoc[];
  leetcodeDaily: LeetcodeDailyDoc[];
  syncRuns: SyncRunDoc[];
};

const STORAGE_KEY = "devhabit:local-store:v1";
const USER_ID = "local_user_1";

const PLAUSIBLE_MAX: Partial<Record<FieldKey, number>> = {
  codingHours: 16,
  sleepHours: 14,
  coffeeIntake: 10,
  aiToolUsageMinutes: 600,
  problemsSolved: 30,
  taskDifficulty: 5,
  experienceLevel: 5,
  programmingScore: 10,
  commits: 60,
  pullRequestsOpened: 15,
  issuesOpened: 20,
  reviews: 25,
  additions: 5000,
  deletions: 5000,
  reposTouched: 8,
  nightCommits: 30,
  longestSessionMinutes: 300,
  burnoutScore: 100,
};

const ALL_FIELD_KEYS: FieldKey[] = FIELDS.map((f) => f.key);
const SELF_FIELD_KEYS: FieldKey[] = SELF_FIELDS.map((f) => f.key);

const FRONTEND = new Set([
  "javascript",
  "typescript",
  "jsx",
  "tsx",
  "html",
  "css",
  "scss",
  "sass",
  "less",
  "vue",
  "svelte",
  "astro",
]);
const BACKEND = new Set([
  "python",
  "go",
  "rust",
  "java",
  "kotlin",
  "c#",
  "php",
  "ruby",
  "elixir",
  "scala",
  "c",
  "c++",
  "sql",
]);
const MOBILE = new Set(["swift", "dart", "objective-c", "kotlin"]);
const INFRA = new Set([
  "dockerfile",
  "docker",
  "yaml",
  "hcl",
  "terraform",
  "bash",
  "shell",
  "makefile",
  "nix",
]);

function bucketOf(language: string): "frontend" | "backend" | "mobile" | "infra" | "other" {
  const key = language.toLowerCase();
  if (FRONTEND.has(key)) return "frontend";
  if (MOBILE.has(key)) return "mobile";
  if (BACKEND.has(key)) return "backend";
  if (INFRA.has(key)) return "infra";
  return "other";
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function round(value: number, dp = 1): number {
  return Number(value.toFixed(dp));
}

function todayString(): string {
  return new Date().toISOString().slice(0, 10);
}

export function createInitialLocalState(today = todayString()): LocalStoreState {
  const rand = mulberry32(202608);
  const spanDays = 45;
  const startDate = shiftDateString(today, -(spanDays - 1));
  const dates = dateRange(startDate, today);
  const now = Date.now();

  const dailyLogs: DailyLogDoc[] = [];
  const githubDaily: GithubDailyDoc[] = [];
  const wakatimeDaily: WakatimeDailyDoc[] = [];
  const burnoutHistory: BurnoutHistoryDoc[] = [];
  const leetcodeDaily: LeetcodeDailyDoc[] = [];

  let lcTotal = 112;
  let lcEasy = 58;
  let lcMed = 44;
  const lcHard = 10;

  for (let i = 0; i < dates.length; i++) {
    const date = dates[i]!;
    const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
    const isWeekend = weekday === 0 || weekday === 6;

    const sleepHours = round(clamp(7.2 + (rand() - 0.5) * 2.1 + (isWeekend ? 0.5 : 0), 5.0, 9.5));
    const energy = clamp((sleepHours - 4.5) / 5, 0, 1);
    const codingHours = round(
      clamp((isWeekend ? 2.4 : 4.8) + energy * 1.9 + (rand() - 0.5) * 2.2, 0.5, 10.5),
    );
    const commits = Math.max(
      0,
      Math.round((isWeekend ? 1.5 : 4.2) + codingHours * 0.75 + (rand() - 0.5) * 3.5),
    );
    const night = commits > 0 && rand() < 0.25 ? Math.min(commits, Math.ceil(rand() * 2)) : 0;
    const morning = Math.round((commits - night) * (0.25 + rand() * 0.2));
    const afternoon = Math.round((commits - night - morning) * (0.45 + rand() * 0.2));
    const evening = Math.max(0, commits - night - morning - afternoon);

    const taskDifficulty = Math.round(clamp(2 + rand() * 2.6, 1, 5));
    const coffeeIntake = Math.round(clamp(1 + (1 - energy) * 2.5 + rand() * 1.2, 0, 6));
    const aiToolUsageMinutes = Math.round(clamp(codingHours * (10 + rand() * 14), 0, 240));
    const problemsSolved = Math.max(0, Math.round(rand() * 3));
    const programmingScore = Math.round(
      clamp(4.5 + energy * 3.0 + (commits > 3 ? 1.0 : 0) + (rand() - 0.5) * 2.2, 1, 10),
    );

    // Leave a few gaps in older logs for realism while preserving a clean recent streak.
    const keepLog = i >= dates.length - 14 || rand() > 0.14;
    if (keepLog) {
      dailyLogs.push({
        _id: `log_${date}`,
        userId: USER_ID,
        date,
        codingHours,
        sleepHours,
        coffeeIntake,
        aiToolUsageMinutes,
        problemsSolved,
        taskDifficulty,
        experienceLevel: 4,
        programmingScore,
        isSeeded: false,
        updatedAt: now - (dates.length - i) * 86_400_000,
      });
    }

    const additions = commits > 0 ? Math.round(commits * (45 + rand() * 65)) : 0;
    const deletions = commits > 0 ? Math.round(additions * (0.35 + rand() * 0.35)) : 0;
    const rawMultiplier = 2.4 + rand() * 1.8;

    githubDaily.push({
      _id: `gh_${date}`,
      userId: USER_ID,
      date,
      commits,
      pullRequestsOpened: commits >= 4 && rand() < 0.4 ? 1 : 0,
      issuesOpened: rand() < 0.22 ? 1 : 0,
      reviews: !isWeekend && rand() < 0.45 ? 1 + (rand() < 0.3 ? 1 : 0) : 0,
      additions,
      deletions,
      additionsRaw: Math.round(additions * rawMultiplier),
      deletionsRaw: Math.round(deletions * rawMultiplier),
      filesChanged: commits > 0 ? Math.max(1, Math.round(commits * (1.8 + rand()))) : 0,
      filesExcluded: commits > 0 && rand() < 0.4 ? Math.ceil(rand() * 3) : 0,
      reposTouched: commits > 0 ? 1 + (commits > 5 ? 1 : 0) : 0,
      commitsByBucket: { night, morning, afternoon, evening },
      detailLevel: i >= dates.length - 30 ? "detailed" : "calendar",
      fetchedAt: now - 3_600_000,
    });

    const wtSeconds = Math.round(clamp(codingHours + (rand() - 0.5) * 0.6, 0.5, 11) * 3600);
    const rawShares = [
      0.52 + rand() * 0.14,
      0.18 + rand() * 0.1,
      0.11 + rand() * 0.06,
      0.08 + rand() * 0.05,
      0.05 + rand() * 0.03,
    ];
    const shareSum = rawShares.reduce((a, b) => a + b, 0);
    const [tsShare, pyShare, cssShare, sqlShare, bashShare] = rawShares.map(
      (s) => s / shareSum,
    ) as [number, number, number, number, number];

    wakatimeDaily.push({
      _id: `wt_${date}`,
      userId: USER_ID,
      date,
      codingSeconds: wtSeconds,
      languages: [
        { name: "TypeScript", seconds: Math.round(wtSeconds * tsShare) },
        { name: "Python", seconds: Math.round(wtSeconds * pyShare) },
        { name: "CSS", seconds: Math.round(wtSeconds * cssShare) },
        { name: "SQL", seconds: Math.round(wtSeconds * sqlShare) },
        { name: "Bash", seconds: Math.round(wtSeconds * bashShare) },
      ],
      projects: [
        { name: "devhabit", seconds: Math.round(wtSeconds * 0.62) },
        { name: "query-workbench", seconds: Math.round(wtSeconds * 0.25) },
        { name: "dotfiles", seconds: Math.round(wtSeconds * 0.13) },
      ],
      longestSessionMinutes: Math.round(
        clamp(55 + codingHours * 14 + (rand() - 0.5) * 35, 25, 210),
      ),
      fetchedAt: now - 1_800_000,
    });

    if (i >= dates.length - 21) {
      const score = Math.round(clamp(22 + Math.sin(i * 0.45) * 14 + (rand() - 0.5) * 10, 8, 58));
      burnoutHistory.push({
        _id: `bh_${date}`,
        userId: USER_ID,
        date,
        score,
        level: score < 33 ? "low" : score < 66 ? "moderate" : "high",
        sampleSize: 12,
        ranAt: now - (dates.length - i) * 86_400_000,
      });
    }

    if (i >= dates.length - 14) {
      const solvedToday = problemsSolved;
      const eToday = solvedToday > 0 ? Math.min(solvedToday, 1) : 0;
      const mToday = Math.max(0, solvedToday - eToday);
      lcEasy += eToday;
      lcMed += mToday;
      lcTotal = lcEasy + lcMed + lcHard;
      const isFirst = leetcodeDaily.length === 0;
      leetcodeDaily.push({
        _id: `lc_${date}`,
        userId: USER_ID,
        date,
        totalSolved: lcTotal,
        easySolved: lcEasy,
        mediumSolved: lcMed,
        hardSolved: lcHard,
        ...(isFirst
          ? {}
          : {
              solvedToday,
              easyToday: eToday,
              mediumToday: mToday,
              hardToday: 0,
              daysSincePrevious: 1,
            }),
        fetchedAt: now - (dates.length - i) * 86_400_000,
      });
    }
  }

  const githubRepos: GithubRepoDoc[] = [
    {
      _id: "repo_1",
      userId: USER_ID,
      fullName: "alexdev/devhabit",
      description:
        "Personal coding habits tracker pairing daily logs with GitHub & WakaTime telemetry.",
      primaryLanguage: "TypeScript",
      topics: ["tanstack-start", "analytics", "productivity", "react"],
      stars: 24,
      isFork: false,
      isPrivate: false,
      pushedAt: `${today}T08:15:00Z`,
      createdAt: "2026-03-12T10:00:00Z",
      fetchedAt: now - 7_200_000,
    },
    {
      _id: "repo_2",
      userId: USER_ID,
      fullName: "alexdev/query-workbench",
      description: "Fast local SQL and parquet explorer for developer analytics datasets.",
      primaryLanguage: "Python",
      topics: ["analytics", "cli", "duckdb"],
      stars: 15,
      isFork: false,
      isPrivate: false,
      pushedAt: `${shiftDateString(today, -3)}T17:40:00Z`,
      createdAt: "2025-11-04T09:00:00Z",
      fetchedAt: now - 7_200_000,
    },
    {
      _id: "repo_3",
      userId: USER_ID,
      fullName: "alexdev/dotfiles",
      description: "Neovim, tmux, and zsh setup kept minimal across Linux and macOS.",
      primaryLanguage: "Lua",
      topics: ["neovim", "dotfiles", "terminal"],
      stars: 7,
      isFork: false,
      isPrivate: false,
      pushedAt: `${shiftDateString(today, -8)}T21:10:00Z`,
      createdAt: "2024-05-19T12:00:00Z",
      fetchedAt: now - 7_200_000,
    },
    {
      _id: "repo_4",
      userId: USER_ID,
      fullName: "alexdev/starter-template-fork",
      description: "Forked starter template.",
      primaryLanguage: "TypeScript",
      topics: ["template"],
      stars: 0,
      isFork: true,
      isPrivate: false,
      pushedAt: `${shiftDateString(today, -25)}T12:00:00Z`,
      createdAt: "2025-02-01T12:00:00Z",
      fetchedAt: now - 7_200_000,
    },
  ];

  const syncRuns: SyncRunDoc[] = [
    {
      _id: "run_1",
      userId: USER_ID,
      kind: "calendar",
      startDate,
      endDate: today,
      daysWritten: dates.length,
      status: "ok",
      ranAt: now - 7_200_000,
    },
    {
      _id: "run_2",
      userId: USER_ID,
      kind: "detailed",
      startDate: shiftDateString(today, -29),
      endDate: today,
      daysWritten: 30,
      status: "ok",
      ranAt: now - 3_600_000,
    },
  ];

  return {
    user: {
      _id: USER_ID,
      name: "Alex Chen",
      email: "alex@devhabit.local",
      githubUsername: "alexdev",
      timezoneOffsetMinutes: 0,
      goals: {
        codingHours: 5,
        sleepHours: 7.5,
        commits: 4,
      },
    },
    dailyLogs,
    githubDaily,
    wakatimeDaily,
    burnoutHistory,
    githubRepos,
    leetcodeDaily,
    syncRuns,
  };
}

type DatasetRowInternal = Record<string, unknown> & {
  date: string;
  hasSelfReported: boolean;
  hasGithub: boolean;
  hasWakatime: boolean;
  hasLeetcode: boolean;
  isSeeded: boolean;
  githubDetailLevel: "calendar" | "detailed" | "migrated" | null;
  codingHoursSource: "wakatime" | "self" | null;
  problemsSolvedSource: "leetcode" | "self" | null;
  commitsByBucket: { night: number; morning: number; afternoon: number; evening: number } | null;
  additionsRaw: number | null;
  deletionsRaw: number | null;
  filesChanged: number | null;
  filesExcluded: number | null;
};

export class LocalConvexEngine {
  private state: LocalStoreState;
  private version = 0;
  private queryCache = new Map<string, unknown>();
  private listeners = new Set<() => void>();
  private persistToStorage: boolean;

  constructor(options?: { initialState?: LocalStoreState; persist?: boolean }) {
    this.persistToStorage = options?.persist ?? typeof window !== "undefined";
    this.state = options?.initialState ?? this.loadState();
  }

  private loadState(): LocalStoreState {
    if (this.persistToStorage && typeof window !== "undefined") {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as LocalStoreState;
          if (parsed && parsed.user && Array.isArray(parsed.dailyLogs)) {
            return parsed;
          }
        }
      } catch {
        // Ignore corrupt localStorage data and re-seed cleanly.
      }
    }
    return createInitialLocalState();
  }

  private saveState(): void {
    this.version += 1;
    this.queryCache.clear();
    if (this.persistToStorage && typeof window !== "undefined") {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
      } catch {
        // Ignore quota errors in restricted sandboxes.
      }
    }
    for (const listener of this.listeners) {
      listener();
    }
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private buildDataset(
    startDate?: string,
    endDate?: string,
    includeSeeded = true,
  ): DatasetRowInternal[] {
    const inRange = (date: string) =>
      (!startDate || date >= startDate) && (!endDate || date <= endDate);

    const logs = this.state.dailyLogs.filter(
      (l) => inRange(l.date) && (includeSeeded || l.isSeeded !== true),
    );
    const github = this.state.githubDaily.filter((g) => inRange(g.date));
    const wakatime = this.state.wakatimeDaily.filter((w) => inRange(w.date));
    const burnout = this.state.burnoutHistory.filter((b) => inRange(b.date));
    const leetcode = this.state.leetcodeDaily.filter((l) => inRange(l.date));

    const logByDate = new Map(logs.map((l) => [l.date, l]));
    const ghByDate = new Map(github.map((g) => [g.date, g]));
    const wtByDate = new Map(wakatime.map((w) => [w.date, w]));
    const bhByDate = new Map(burnout.map((b) => [b.date, b]));
    const lcByDate = new Map(leetcode.map((l) => [l.date, l]));

    const dates = [
      ...new Set([...logByDate.keys(), ...ghByDate.keys(), ...wtByDate.keys()]),
    ].sort();

    return dates.map((date) => {
      const log = logByDate.get(date);
      const gh = ghByDate.get(date);
      const wt = wtByDate.get(date);
      const bh = bhByDate.get(date);
      const lc = lcByDate.get(date);

      const row: DatasetRowInternal = {
        date,
        hasSelfReported: Boolean(log),
        hasGithub: Boolean(gh),
        hasWakatime: Boolean(wt),
        hasLeetcode: Boolean(lc),
        isSeeded: log?.isSeeded === true,
        githubDetailLevel: gh?.detailLevel ?? null,
        codingHoursSource: wt && wt.codingSeconds > 0 ? "wakatime" : log ? "self" : null,
        problemsSolvedSource: null,
        commitsByBucket: gh?.commitsByBucket ?? null,
        additionsRaw: gh?.additionsRaw ?? null,
        deletionsRaw: gh?.deletionsRaw ?? null,
        filesChanged: gh?.filesChanged ?? null,
        filesExcluded: gh?.filesExcluded ?? null,
      };

      for (const key of SELF_FIELD_KEYS) {
        row[key] = log ? (log[key as keyof DailyLogDoc] ?? null) : null;
      }

      row["commits"] = gh ? gh.commits : null;
      row["pullRequestsOpened"] = gh ? gh.pullRequestsOpened : null;
      row["issuesOpened"] = gh ? gh.issuesOpened : null;
      row["reviews"] = gh ? gh.reviews : null;
      row["additions"] = gh?.additions ?? null;
      row["deletions"] = gh?.deletions ?? null;
      row["reposTouched"] = gh?.reposTouched ?? null;
      row["nightCommits"] = gh?.commitsByBucket?.night ?? null;
      row["longestSessionMinutes"] = wt?.longestSessionMinutes ?? null;
      row["burnoutScore"] = bh?.score ?? null;

      if (row.codingHoursSource === "wakatime" && wt) {
        row["codingHours"] = wt.codingSeconds / 3600;
      }

      const lcClean = lc && lc.daysSincePrevious === 1 && typeof lc.solvedToday === "number";
      row.problemsSolvedSource = lcClean ? "leetcode" : log ? "self" : null;
      if (row.problemsSolvedSource === "leetcode" && lc) {
        row["problemsSolved"] = lc.solvedToday;
      }

      return row;
    });
  }

  private columnOf(rows: DatasetRowInternal[], key: string): number[] {
    return rows.map((r) => (typeof r[key] === "number" ? (r[key] as number) : NaN));
  }

  private computeBurnoutRisk() {
    const WINDOW_DAYS = 14;
    const today = todayString();
    const recentStart = shiftDateString(today, -(WINDOW_DAYS - 1));
    const priorEnd = shiftDateString(recentStart, -1);
    const priorStart = shiftDateString(priorEnd, -(WINDOW_DAYS - 1));

    const buildWindow = (start: string, end: string) => {
      const rows = new Map<string, Record<string, number | boolean | undefined>>();
      const ensure = (d: string) => {
        if (!rows.has(d)) rows.set(d, {});
        return rows.get(d)!;
      };
      for (const log of this.state.dailyLogs) {
        if (log.date < start || log.date > end) continue;
        Object.assign(ensure(log.date), {
          hasLog: true,
          codingHours: log.codingHours,
          sleepHours: log.sleepHours,
          coffeeIntake: log.coffeeIntake,
          taskDifficulty: log.taskDifficulty,
        });
      }
      for (const gh of this.state.githubDaily) {
        if (gh.date < start || gh.date > end) continue;
        const b = gh.commitsByBucket;
        Object.assign(ensure(gh.date), {
          commits: gh.commits,
          nightCommits: b?.night ?? 0,
          totalBucketed: b ? b.night + b.morning + b.afternoon + b.evening : 0,
        });
      }
      for (const wt of this.state.wakatimeDaily) {
        if (wt.date < start || wt.date > end) continue;
        if (wt.codingSeconds > 0) {
          ensure(wt.date)["codingHours"] = wt.codingSeconds / 3600;
        }
      }
      const list = [...rows.values()];
      const loggedDays = list.filter((r) => r["hasLog"] === true).length;
      const avg = (k: string) =>
        mean(list.map((r) => r[k]).filter((v): v is number => typeof v === "number"));
      const withBuckets = list.filter(
        (r) => typeof r["totalBucketed"] === "number" && (r["totalBucketed"] as number) > 0,
      );
      const totalNight = withBuckets.reduce((s, r) => s + ((r["nightCommits"] as number) ?? 0), 0);
      const totalBucketed = withBuckets.reduce(
        (s, r) => s + ((r["totalBucketed"] as number) ?? 0),
        0,
      );
      return {
        loggedDays,
        sleepHours: avg("sleepHours"),
        codingHours: avg("codingHours"),
        commits: avg("commits"),
        taskDifficulty: avg("taskDifficulty"),
        coffeeIntake: avg("coffeeIntake"),
        nightShare: totalBucketed > 0 ? totalNight / totalBucketed : null,
      };
    };

    const recent = buildWindow(recentStart, today);
    const prior = buildWindow(priorStart, priorEnd);

    if (recent.loggedDays < MIN_DAYS_FOR_BURNOUT) {
      return {
        score: null,
        level: null,
        sampleSize: recent.loggedDays,
        windowDays: WINDOW_DAYS,
        components: [],
        reason: "insufficient-data",
        minDays: MIN_DAYS_FOR_BURNOUT,
      };
    }

    const comp = (
      key: string,
      label: string,
      rVal: number | null,
      pVal: number | null,
      span: number,
      dir: 1 | -1,
      unit: string,
    ) => {
      if (rVal === null || pVal === null) {
        return {
          key,
          label,
          available: false,
          recent: null,
          prior: null,
          delta: null,
          unit,
          risk: 0,
        };
      }
      const delta = rVal - pVal;
      const risk = clamp((dir * delta) / span, 0, 1);
      return { key, label, available: true, recent: rVal, prior: pVal, delta, unit, risk };
    };

    const components = [
      comp("sleep", "Sleep", recent.sleepHours, prior.sleepHours, 2, -1, "h/day"),
      comp("hoursUp", "Coding hours", recent.codingHours, prior.codingHours, 2, 1, "h/day"),
      comp("outputDown", "Commit output", recent.commits, prior.commits, 3, -1, "commits/day"),
      comp(
        "nightShare",
        "Late-night coding share",
        recent.nightShare,
        prior.nightShare,
        0.3,
        1,
        "fraction",
      ),
      comp(
        "difficulty",
        "Task difficulty",
        recent.taskDifficulty,
        prior.taskDifficulty,
        1.5,
        1,
        "1-5",
      ),
      comp("coffee", "Coffee intake", recent.coffeeIntake, prior.coffeeIntake, 2, 1, "cups/day"),
    ];

    const available = components.filter((c) => c.available);
    const score =
      available.length === 0 ? null : Math.round((mean(available.map((c) => c.risk)) ?? 0) * 100);
    const level: "low" | "moderate" | "high" | null =
      score === null ? null : score < 33 ? "low" : score < 66 ? "moderate" : "high";

    return {
      score,
      level,
      sampleSize: recent.loggedDays,
      windowDays: WINDOW_DAYS,
      components,
      reason: null,
    };
  }

  runQuery(name: string, args: Record<string, unknown> = {}): unknown {
    const cacheKey = `${this.version}:${name}:${JSON.stringify(args)}`;
    if (this.queryCache.has(cacheKey)) {
      return this.queryCache.get(cacheKey);
    }
    const result = this.computeQuery(name, args);
    this.queryCache.set(cacheKey, result);
    return result;
  }

  private computeQuery(name: string, args: Record<string, unknown>): unknown {
    switch (name) {
      case "users:getCurrentUser":
        return { ...this.state.user };

      case "seed:isSeedingEnabled":
        return true;

      case "dailyLogs:getLogForDate": {
        const date = String(args["date"] ?? "");
        return this.state.dailyLogs.find((l) => l.date === date) ?? null;
      }

      case "dailyLogs:getLogsInRange": {
        const startDate = String(args["startDate"] ?? "");
        const endDate = String(args["endDate"] ?? "");
        return this.state.dailyLogs
          .filter((l) => l.date >= startDate && l.date <= endDate)
          .sort((a, b) => a.date.localeCompare(b.date));
      }

      case "analytics:getSummaryStats": {
        const days = typeof args["days"] === "number" ? args["days"] : 7;
        const endDate = todayString();
        const startDate = shiftDateString(endDate, -(Math.max(days, 1) - 1));
        const data = this.buildDataset(startDate, endDate, true);
        const sum = (k: string) =>
          data.reduce((acc, r) => (typeof r[k] === "number" ? acc + (r[k] as number) : acc), 0);
        const avg = (k: string) => {
          const vals = data.map((r) => r[k]).filter((v): v is number => typeof v === "number");
          return vals.length ? mean(vals) : null;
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
      }

      case "analytics:getTodaySnapshot": {
        const today = todayString();
        const refStart = shiftDateString(today, -30);
        const refEnd = shiftDateString(today, -1);
        const todayRows = this.buildDataset(today, today, false);
        const refRows = this.buildDataset(refStart, refEnd, false);
        const todayRow = todayRows[0] ?? null;
        const codingHours =
          typeof todayRow?.["codingHours"] === "number"
            ? (todayRow["codingHours"] as number)
            : null;
        const source = todayRow?.codingHoursSource ?? null;
        const refVals = refRows
          .map((r) => r["codingHours"])
          .filter((v): v is number => typeof v === "number");
        const personalAverage = refVals.length >= 5 ? mean(refVals) : null;
        const goalHours = this.state.user.goals?.codingHours ?? null;
        const referenceKind =
          goalHours !== null ? "goal" : personalAverage !== null ? "average" : "default";
        return {
          date: today,
          codingHours,
          source,
          referenceHours: goalHours ?? personalAverage ?? 4,
          referenceKind,
          referenceIsPersonal: referenceKind !== "default",
        };
      }

      case "analytics:getDataset": {
        const startDate = typeof args["startDate"] === "string" ? args["startDate"] : undefined;
        const endDate = typeof args["endDate"] === "string" ? args["endDate"] : undefined;
        const includeSeeded =
          typeof args["includeSeeded"] === "boolean" ? args["includeSeeded"] : true;
        return this.buildDataset(startDate, endDate, includeSeeded);
      }

      case "analytics:getDescriptiveStats": {
        const startDate = typeof args["startDate"] === "string" ? args["startDate"] : undefined;
        const endDate = typeof args["endDate"] === "string" ? args["endDate"] : undefined;
        const includeSeeded =
          typeof args["includeSeeded"] === "boolean" ? args["includeSeeded"] : true;
        const data = this.buildDataset(startDate, endDate, includeSeeded);
        const rows = ALL_FIELD_KEYS.map((key) => {
          const def = FIELD_BY_KEY[key]!;
          const stats = describe(this.columnOf(data, key));
          return {
            key,
            label: def.label,
            source: def.source,
            unit: def.unit ?? null,
            ...stats,
            missingDays: data.length - stats.n,
          };
        });
        return { rows, totalDays: data.length };
      }

      case "analytics:getCorrelationMatrix": {
        const startDate = typeof args["startDate"] === "string" ? args["startDate"] : undefined;
        const endDate = typeof args["endDate"] === "string" ? args["endDate"] : undefined;
        const includeSeeded =
          typeof args["includeSeeded"] === "boolean" ? args["includeSeeded"] : true;
        const data = this.buildDataset(startDate, endDate, includeSeeded);
        const columns = Object.fromEntries(ALL_FIELD_KEYS.map((k) => [k, this.columnOf(data, k)]));
        const matrix: Record<string, Record<string, unknown>> = {};
        for (const a of ALL_FIELD_KEYS) {
          matrix[a] = {};
          for (const b of ALL_FIELD_KEYS) {
            const { r, n, p } = pearson(columns[a] ?? [], columns[b] ?? []);
            const underpowered = n < MIN_PAIRS_FOR_CORRELATION;
            matrix[a]![b] = {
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
          fields: ALL_FIELD_KEYS.map((key) => ({
            key,
            label: FIELD_BY_KEY[key]!.label,
            source: FIELD_BY_KEY[key]!.source,
          })),
          totalDays: data.length,
          minPairs: MIN_PAIRS_FOR_CORRELATION,
        };
      }

      case "analytics:getLaggedCorrelations": {
        const predictorField = String(args["predictorField"] ?? "sleepHours");
        const outcomeField = String(args["outcomeField"] ?? "commits");
        const maxLag = typeof args["maxLag"] === "number" ? args["maxLag"] : 3;
        const includeSeeded =
          typeof args["includeSeeded"] === "boolean" ? args["includeSeeded"] : true;
        const data = this.buildDataset(undefined, undefined, includeSeeded);
        const byDate = new Map(data.map((r) => [r.date, r]));
        const limit = clamp(Math.floor(maxLag), 0, 7);
        const lags = [];
        for (let lag = 0; lag <= limit; lag++) {
          const xs: number[] = [];
          const ys: number[] = [];
          for (const row of data) {
            const outRow = byDate.get(shiftDateString(row.date, lag));
            if (!outRow) continue;
            const x = row[predictorField];
            const y = outRow[outcomeField];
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
          predictorLabel: FIELD_BY_KEY[predictorField]?.label ?? predictorField,
          outcomeLabel: FIELD_BY_KEY[outcomeField]?.label ?? outcomeField,
          testsRun: limit + 1,
          bonferroniAlpha: 0.05 / (limit + 1),
        };
      }

      case "analytics:getRollingAverages": {
        const startDate = String(args["startDate"] ?? shiftDateString(todayString(), -29));
        const endDate = String(args["endDate"] ?? todayString());
        const windowDays = typeof args["windowDays"] === "number" ? args["windowDays"] : 7;
        const includeSeeded =
          typeof args["includeSeeded"] === "boolean" ? args["includeSeeded"] : true;
        const win = clamp(Math.floor(windowDays), 2, 30);
        const bufferStart = shiftDateString(startDate, -(win - 1));
        const data = this.buildDataset(bufferStart, endDate, includeSeeded);
        const byDate = new Map(data.map((r) => [r.date, r]));
        return dateRange(startDate, endDate).map((date) => {
          const windowStart = shiftDateString(date, -(win - 1));
          const windowRows = data.filter((r) => r.date >= windowStart && r.date <= date);
          const averages: Record<string, number | null> = {};
          for (const key of ALL_FIELD_KEYS) {
            const vals = windowRows
              .map((r) => r[key])
              .filter((v): v is number => typeof v === "number");
            averages[key] = vals.length > 0 ? mean(vals) : null;
          }
          return {
            date,
            sampleSize: windowRows.length,
            averages,
            raw: byDate.get(date) ?? null,
          };
        });
      }

      case "analytics:getDataQuality": {
        const startDate = typeof args["startDate"] === "string" ? args["startDate"] : undefined;
        const endDate = typeof args["endDate"] === "string" ? args["endDate"] : undefined;
        const data = this.buildDataset(startDate, endDate, true);
        if (data.length === 0) {
          return {
            timezoneOffsetMinutes: this.state.user.timezoneOffsetMinutes ?? null,
            lineFiltering: {
              additions: 0,
              additionsRaw: 0,
              deletions: 0,
              deletionsRaw: 0,
              filesChanged: 0,
              filesExcluded: 0,
              excludedShare: 0,
            },
            totalDays: 0,
            calendarDays: 0,
            coverage: { both: 0, selfOnly: 0, githubOnly: 0, missing: 0 },
            seededDays: 0,
            outliers: [],
            fieldCompleteness: [],
            githubDetail: { calendar: 0, detailed: 0, migrated: 0 },
            longestGap: 0,
            syncRuns: [],
          };
        }
        const firstDate = startDate ?? data[0]!.date;
        const lastDate = endDate ?? data[data.length - 1]!.date;
        const allDates = dateRange(firstDate, lastDate);
        const byDate = new Map(data.map((r) => [r.date, r]));

        let both = 0;
        let selfOnly = 0;
        let githubOnly = 0;
        let missing = 0;
        let longestGap = 0;
        let currentGap = 0;

        for (const d of allDates) {
          const row = byDate.get(d);
          const hasSelf = row?.hasSelfReported === true;
          const hasGh = row?.hasGithub === true;
          if (hasSelf && hasGh) both++;
          else if (hasSelf) selfOnly++;
          else if (hasGh) githubOnly++;
          else missing++;

          if (!hasSelf) {
            currentGap++;
            longestGap = Math.max(longestGap, currentGap);
          } else {
            currentGap = 0;
          }
        }

        const fieldCompleteness = ALL_FIELD_KEYS.map((key) => {
          const def = FIELD_BY_KEY[key]!;
          const present = data.filter((r) => typeof r[key] === "number").length;
          return {
            key,
            label: def.label,
            source: def.source,
            present,
            completeness: allDates.length === 0 ? 0 : present / allDates.length,
          };
        });

        const outliers = [];
        for (const key of ALL_FIELD_KEYS) {
          const def = FIELD_BY_KEY[key]!;
          const pMax = PLAUSIBLE_MAX[key];
          if (pMax === undefined) continue;
          for (const row of data) {
            const value = row[key];
            if (typeof value !== "number") continue;
            if (value > pMax || (def.min !== undefined && value < def.min)) {
              outliers.push({
                date: row.date,
                key,
                label: def.label,
                value,
                reason: value > pMax ? "above plausible range" : "below allowed minimum",
                bound: value > pMax ? pMax : (def.min ?? 0),
              });
            }
          }
        }

        const githubDetail = { calendar: 0, detailed: 0, migrated: 0 };
        for (const row of data) {
          if (row.githubDetailLevel) {
            githubDetail[row.githubDetailLevel]++;
          }
        }

        const cleaned = data.reduce(
          (acc, row) => ({
            additions: acc.additions + ((row["additions"] as number | null) ?? 0),
            additionsRaw: acc.additionsRaw + (row.additionsRaw ?? 0),
            deletions: acc.deletions + ((row["deletions"] as number | null) ?? 0),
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

        const rawTotal = cleaned.additionsRaw + cleaned.deletionsRaw;
        return {
          timezoneOffsetMinutes: this.state.user.timezoneOffsetMinutes ?? null,
          lineFiltering: {
            ...cleaned,
            excludedShare:
              rawTotal === 0 ? 0 : 1 - (cleaned.additions + cleaned.deletions) / rawTotal,
          },
          totalDays: data.length,
          calendarDays: allDates.length,
          firstDate,
          lastDate,
          coverage: { both, selfOnly, githubOnly, missing },
          seededDays: data.filter((r) => r.isSeeded).length,
          outliers: outliers.sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 25),
          fieldCompleteness,
          githubDetail,
          longestGap,
          syncRuns: [...this.state.syncRuns]
            .sort((a, b) => b.ranAt - a.ranAt)
            .slice(0, 8)
            .map((run) => ({
              kind: run.kind,
              startDate: run.startDate,
              endDate: run.endDate,
              daysWritten: run.daysWritten,
              status: run.status,
              message: run.message ?? null,
              ranAt: run.ranAt,
            })),
        };
      }

      case "streaks:getLoggingStreak": {
        const calendarDays = typeof args["calendarDays"] === "number" ? args["calendarDays"] : 182;
        const today = todayString();
        const calendarStart = shiftDateString(today, -(calendarDays - 1));
        const realLogs = this.state.dailyLogs.filter((l) => l.isSeeded !== true);
        const { current, longest } = streaksFrom(
          realLogs.map((l) => l.date),
          today,
        );
        const byDate = new Map(realLogs.map((l) => [l.date, l]));
        const calendar = [];
        for (let i = 0; i < calendarDays; i++) {
          const date = shiftDateString(calendarStart, i);
          const log = byDate.get(date);
          calendar.push({
            date,
            logged: Boolean(log),
            codingHours: typeof log?.codingHours === "number" ? log.codingHours : null,
          });
        }
        return {
          current,
          longest,
          today,
          loggedToday: byDate.has(today),
          calendarDays,
          daysLoggedInWindow: calendar.filter((d) => d.logged).length,
          calendar,
        };
      }

      case "achievements:getAchievements": {
        const realLogs = this.state.dailyLogs.filter((l) => l.isSeeded !== true);
        const today = todayString();
        const { longest: longestStreak } = streaksFrom(
          realLogs.map((l) => l.date),
          today,
        );
        const calendarStart = shiftDateString(today, -181);
        const daysLoggedInWindow = realLogs.filter((l) => l.date >= calendarStart).length;
        const distinctLanguages = new Set<string>();
        let totalCodingSeconds = 0;
        for (const row of this.state.wakatimeDaily) {
          totalCodingSeconds += row.codingSeconds;
          for (const entry of row.languages ?? []) distinctLanguages.add(entry.name);
        }
        const totalCommits = this.state.githubDaily.reduce((s, r) => s + r.commits, 0);
        const totalReviews = this.state.githubDaily.reduce((s, r) => s + r.reviews, 0);
        const latestLeetcode = [...this.state.leetcodeDaily]
          .sort((a, b) => a.date.localeCompare(b.date))
          .at(-1);

        const defs = [
          {
            key: "first_log",
            label: "First entry",
            description: "Logged your first real day.",
            target: 1,
            current: realLogs.length,
          },
          {
            key: "week_streak",
            label: "One-week streak",
            description: "Logged seven days in a row at some point.",
            target: 7,
            current: longestStreak,
          },
          {
            key: "month_streak",
            label: "One-month streak",
            description: "Logged thirty days in a row at some point.",
            target: 30,
            current: longestStreak,
          },
          {
            key: "consistent",
            label: "Showed up",
            description: "Logged at least 60 of the last 182 days.",
            target: 60,
            current: daysLoggedInWindow,
          },
          {
            key: "github_connected",
            label: "GitHub synced",
            description: "Backfilled at least one day of commit history.",
            target: 1,
            current: this.state.githubDaily.length > 0 ? 1 : 0,
          },
          {
            key: "wakatime_connected",
            label: "WakaTime synced",
            description: "Synced at least one day of measured coding time.",
            target: 1,
            current: this.state.wakatimeDaily.length > 0 ? 1 : 0,
          },
          {
            key: "leetcode_connected",
            label: "LeetCode synced",
            description: "Connected LeetCode and recorded a snapshot.",
            target: 1,
            current: this.state.leetcodeDaily.length > 0 ? 1 : 0,
          },
          {
            key: "century_solver",
            label: "Century club",
            description: "Solved 100 problems on LeetCode (lifetime total).",
            target: 100,
            current: latestLeetcode?.totalSolved ?? 0,
          },
          {
            key: "polyglot",
            label: "Polyglot",
            description: "Tracked time in five or more languages.",
            target: 5,
            current: distinctLanguages.size,
          },
          {
            key: "reviewer",
            label: "Reviewer",
            description:
              "Reviewed ten or more pull requests — helping other people's code, not just your own.",
            target: 10,
            current: totalReviews,
          },
          {
            key: "prolific_committer",
            label: "Prolific committer",
            description: "500 commits, measured from the GitHub API.",
            target: 500,
            current: totalCommits,
          },
          {
            key: "focused",
            label: "Focused",
            description: "50 hours of measured coding time, tracked by WakaTime.",
            target: 50,
            current: totalCodingSeconds / 3600,
          },
        ];

        const achievements = defs.map((d) => ({
          key: d.key,
          label: d.label,
          description: d.description,
          target: d.target,
          current: Math.min(d.current, d.target),
          earned: d.current >= d.target,
        }));
        return {
          earnedCount: achievements.filter((a) => a.earned).length,
          totalCount: achievements.length,
          achievements,
        };
      }

      case "burnout:getBurnoutRisk":
        return this.computeBurnoutRisk();

      case "burnoutHistory:getBurnoutHistory": {
        const days = typeof args["days"] === "number" ? args["days"] : 90;
        const span = clamp(Math.floor(days), 1, 365);
        return [...this.state.burnoutHistory]
          .sort((a, b) => b.date.localeCompare(a.date))
          .slice(0, span)
          .sort((a, b) => a.date.localeCompare(b.date))
          .map((r) => ({
            date: r.date,
            score: r.score,
            level: r.level,
            sampleSize: r.sampleSize,
          }));
      }

      case "predictions:predictOutput": {
        const predictorField = String(args["predictorField"] ?? "sleepHours");
        const outputField = String(args["outputField"] ?? "commits");
        const plannedValue = Number(args["plannedValue"] ?? 7);
        const lag = clamp(Math.floor(typeof args["lag"] === "number" ? args["lag"] : 0), 0, 7);

        if (predictorField === outputField && lag === 0) {
          return {
            sampleSize: 0,
            predicted: null,
            low: null,
            high: null,
            slope: null,
            intercept: null,
            rSquared: null,
            slopeP: null,
            slopeSe: null,
            significant: false,
            seededPairs: 0,
            reason: "same-field",
          };
        }

        const data = this.buildDataset(undefined, undefined, true);
        const byDate = new Map(data.map((r) => [r.date, r]));
        const xs: number[] = [];
        const ys: number[] = [];
        let seededPairs = 0;

        for (const row of data) {
          const outcomeRow = lag === 0 ? row : byDate.get(shiftDateString(row.date, lag));
          if (!outcomeRow) continue;
          const x = row[predictorField];
          const y = outcomeRow[outputField];
          if (typeof x !== "number" || typeof y !== "number") continue;
          xs.push(x);
          ys.push(y);
          if (row.isSeeded || outcomeRow.isSeeded) seededPairs++;
        }

        if (xs.length < MIN_SAMPLE_FOR_REGRESSION) {
          return {
            sampleSize: xs.length,
            predicted: null,
            low: null,
            high: null,
            slope: null,
            intercept: null,
            rSquared: null,
            slopeP: null,
            slopeSe: null,
            significant: false,
            seededPairs,
            reason: "insufficient-data",
            minSample: MIN_SAMPLE_FOR_REGRESSION,
          };
        }

        const fit = linearRegression(xs, ys);
        if (!fit) {
          return {
            sampleSize: xs.length,
            predicted: null,
            low: null,
            high: null,
            slope: null,
            intercept: null,
            rSquared: null,
            slopeP: null,
            slopeSe: null,
            significant: false,
            seededPairs,
            reason: "no-variation",
            minSample: MIN_SAMPLE_FOR_REGRESSION,
          };
        }

        const predicted = fit.slope * plannedValue + fit.intercept;
        const margin = predictionMargin(fit, plannedValue);
        const outDef = FIELD_BY_KEY[outputField];
        const predDef = FIELD_BY_KEY[predictorField];
        const clampOut = (v: number | null) => {
          if (v === null) return null;
          let res = v;
          if (outDef?.min !== undefined && res < outDef.min) res = outDef.min;
          if (outDef?.max !== undefined && res > outDef.max) res = outDef.max;
          return res;
        };

        const observedMin = Math.min(...xs);
        const observedMax = Math.max(...xs);

        return {
          sampleSize: xs.length,
          lag,
          predicted: clampOut(predicted),
          low: margin === null ? null : clampOut(predicted - margin),
          high: margin === null ? null : clampOut(predicted + margin),
          slope: fit.slope,
          intercept: fit.intercept,
          rSquared: fit.rSquared,
          slopeSe: fit.slopeSe,
          slopeP: fit.slopeP,
          significant: fit.slopeP !== null && fit.slopeP < ALPHA,
          alpha: ALPHA,
          seededPairs,
          extrapolating: plannedValue < observedMin || plannedValue > observedMax,
          observedRange: { min: observedMin, max: observedMax },
          predictorSource: predDef?.source ?? "self",
          outputSource: outDef?.source ?? "github",
          minSample: MIN_SAMPLE_FOR_REGRESSION,
          reason: null,
        };
      }

      case "profile:getLanguageBreakdown": {
        const days = typeof args["days"] === "number" ? args["days"] : 90;
        const endDate = todayString();
        const startDate = shiftDateString(endDate, -(days - 1));
        const rows = this.state.wakatimeDaily.filter(
          (r) => r.date >= startDate && r.date <= endDate,
        );
        const secondsByName = new Map<string, number>();
        const daysByName = new Map<string, number>();
        let totalSeconds = 0;
        for (const row of rows) {
          for (const entry of row.languages ?? []) {
            secondsByName.set(entry.name, (secondsByName.get(entry.name) ?? 0) + entry.seconds);
            daysByName.set(entry.name, (daysByName.get(entry.name) ?? 0) + 1);
            totalSeconds += entry.seconds;
          }
        }
        const languages = [...secondsByName.entries()]
          .map(([langName, seconds]) => ({
            name: langName,
            seconds,
            hours: seconds / 3600,
            share: totalSeconds > 0 ? seconds / totalSeconds : 0,
            days: daysByName.get(langName) ?? 0,
            bucket: bucketOf(langName),
          }))
          .sort((a, b) => b.seconds - a.seconds);
        const byBucket = { frontend: 0, backend: 0, mobile: 0, infra: 0, other: 0 };
        for (const lang of languages) {
          byBucket[lang.bucket] += lang.seconds;
        }
        return {
          startDate,
          endDate,
          windowDays: days,
          totalHours: totalSeconds / 3600,
          daysWithData: rows.filter((r) => (r.languages ?? []).length > 0).length,
          languages,
          byBucket,
        };
      }

      case "profile:getProjectBreakdown": {
        const days = typeof args["days"] === "number" ? args["days"] : 90;
        const endDate = todayString();
        const startDate = shiftDateString(endDate, -(days - 1));
        const rows = this.state.wakatimeDaily.filter(
          (r) => r.date >= startDate && r.date <= endDate,
        );
        const secondsByName = new Map<string, number>();
        const daysByName = new Map<string, number>();
        let totalSeconds = 0;
        for (const row of rows) {
          for (const entry of row.projects ?? []) {
            secondsByName.set(entry.name, (secondsByName.get(entry.name) ?? 0) + entry.seconds);
            daysByName.set(entry.name, (daysByName.get(entry.name) ?? 0) + 1);
            totalSeconds += entry.seconds;
          }
        }
        const projects = [...secondsByName.entries()]
          .map(([projName, seconds]) => ({
            name: projName,
            seconds,
            hours: seconds / 3600,
            share: totalSeconds > 0 ? seconds / totalSeconds : 0,
            days: daysByName.get(projName) ?? 0,
          }))
          .sort((a, b) => b.seconds - a.seconds);
        return {
          startDate,
          endDate,
          windowDays: days,
          totalHours: totalSeconds / 3600,
          daysWithData: rows.filter((r) => (r.projects ?? []).length > 0).length,
          projects,
        };
      }

      case "profile:getRepoProfile": {
        const repos = this.state.githubRepos;
        if (repos.length === 0) {
          return {
            total: 0,
            owned: 0,
            forks: 0,
            languages: [],
            topics: [],
            recent: [],
            syncedAt: null,
          };
        }
        const owned = repos.filter((r) => !r.isFork);
        const countBy = (
          list: GithubRepoDoc[],
          pick: (r: GithubRepoDoc) => (string | undefined)[],
        ) => {
          const counts = new Map<string, number>();
          for (const r of list) {
            for (const val of pick(r)) {
              if (!val) continue;
              counts.set(val, (counts.get(val) ?? 0) + 1);
            }
          }
          return [...counts.entries()]
            .map(([entryName, count]) => ({ name: entryName, count }))
            .sort((a, b) => b.count - a.count);
        };
        const recent = [...owned]
          .sort((a, b) => (b.pushedAt ?? "").localeCompare(a.pushedAt ?? ""))
          .slice(0, 6)
          .map((r) => ({
            fullName: r.fullName,
            description: r.description ?? null,
            primaryLanguage: r.primaryLanguage ?? null,
            topics: r.topics.slice(0, 4),
            stars: r.stars,
            isPrivate: r.isPrivate,
            pushedAt: r.pushedAt ?? null,
          }));
        return {
          total: repos.length,
          owned: owned.length,
          forks: repos.length - owned.length,
          languages: countBy(owned, (r) => [r.primaryLanguage]),
          topics: countBy(owned, (r) => r.topics).slice(0, 12),
          recent,
          syncedAt: Math.max(...repos.map((r) => r.fetchedAt)),
        };
      }

      case "profile:getExperienceSignals": {
        const activeDates = this.state.githubDaily
          .filter((g) => g.commits > 0)
          .map((g) => g.date)
          .sort();
        const firstActive = activeDates[0] ?? null;
        const lastActive = activeDates.at(-1) ?? null;
        const languageNames = new Set<string>();
        for (const row of this.state.wakatimeDaily) {
          for (const entry of row.languages ?? []) languageNames.add(entry.name);
        }
        const totals = this.state.githubDaily.reduce(
          (acc, row) => ({
            commits: acc.commits + row.commits,
            reviews: acc.reviews + row.reviews,
            pullRequests: acc.pullRequests + row.pullRequestsOpened,
            repos: Math.max(acc.repos, row.reposTouched ?? 0),
          }),
          { commits: 0, reviews: 0, pullRequests: 0, repos: 0 },
        );
        const observedSpanDays =
          firstActive && lastActive ? daysBetween(firstActive, lastActive) + 1 : 0;
        const realLogs = this.state.dailyLogs
          .filter((l) => l.isSeeded !== true)
          .sort((a, b) => a.date.localeCompare(b.date));
        const lastReal = realLogs.at(-1);
        return {
          observedSpanDays,
          firstActiveDate: firstActive,
          lastActiveDate: lastActive,
          activeDays: activeDates.length,
          distinctLanguages: languageNames.size,
          languageNames: [...languageNames],
          totalCommits: totals.commits,
          totalReviews: totals.reviews,
          totalPullRequests: totals.pullRequests,
          reposTouched: totals.repos,
          selfRatedExperience: lastReal?.experienceLevel ?? null,
          selfRatedFrom: lastReal?.date ?? null,
        };
      }

      case "profile:getProductivityIndex": {
        const WINDOW = 14;
        const MIN_DAYS = 7;
        const today = todayString();
        const recentStart = shiftDateString(today, -(WINDOW - 1));
        const priorEnd = shiftDateString(recentStart, -1);
        const priorStart = shiftDateString(priorEnd, -(WINDOW - 1));
        const dataset = this.buildDataset(priorStart, today, false);
        const recent = dataset.filter((r) => r.date >= recentStart);
        const prior = dataset.filter((r) => r.date >= priorStart && r.date <= priorEnd);

        if (recent.length < MIN_DAYS || prior.length < MIN_DAYS) {
          return {
            index: null,
            reason: "insufficient-data",
            minDays: MIN_DAYS,
            recentDays: recent.length,
            priorDays: prior.length,
            windowDays: WINDOW,
            components: [],
          };
        }

        const totalsOf = (rows: DatasetRowInternal[]) => {
          const vals = (k: string) =>
            rows.map((r) => r[k]).filter((v): v is number => typeof v === "number");
          return {
            commits: mean(vals("commits")),
            codingHours: mean(vals("codingHours")),
            problemsSolved: mean(vals("problemsSolved")),
            shipped: mean(
              rows
                .filter(
                  (r) =>
                    typeof r["pullRequestsOpened"] === "number" || typeof r["reviews"] === "number",
                )
                .map(
                  (r) =>
                    ((r["pullRequestsOpened"] as number | null) ?? 0) +
                    ((r["reviews"] as number | null) ?? 0),
                ),
            ),
          };
        };

        const rT = totalsOf(recent);
        const pT = totalsOf(prior);
        const signals = [
          { key: "commits", label: "Commits" },
          { key: "codingHours", label: "Coding hours" },
          { key: "problemsSolved", label: "Problems solved" },
          { key: "shipped", label: "PRs and reviews" },
        ] as const;

        const components = signals.map((s) => {
          const nowVal = rT[s.key];
          const beforeVal = pT[s.key];
          const available =
            nowVal !== null && beforeVal !== null && Number.isFinite(nowVal) && beforeVal > 0;
          return {
            key: s.key,
            label: s.label,
            recent: nowVal,
            prior: beforeVal,
            ratio: available ? Math.min(nowVal / beforeVal, 3) : null,
            available,
          };
        });

        const usable = components.filter((c) => c.available && c.ratio !== null);
        if (usable.length === 0) {
          return {
            index: null,
            reason: "no-baseline",
            minDays: MIN_DAYS,
            recentDays: recent.length,
            priorDays: prior.length,
            windowDays: WINDOW,
            components,
          };
        }

        const idx = Math.round((mean(usable.map((c) => c.ratio!)) ?? 1) * 100);
        return {
          index: idx,
          reason: null,
          windowDays: WINDOW,
          recentDays: recent.length,
          priorDays: prior.length,
          signalsUsed: usable.length,
          signalsTotal: signals.length,
          components,
        };
      }

      case "accuracy:getAccuracyReport": {
        const days = typeof args["days"] === "number" ? args["days"] : 90;
        const endDate = todayString();
        const startDate = shiftDateString(endDate, -(days - 1));
        const realLogs = this.state.dailyLogs.filter(
          (l) => l.isSeeded !== true && l.date >= startDate && l.date <= endDate,
        );
        const wtByDate = new Map(this.state.wakatimeDaily.map((w) => [w.date, w]));
        const lcByDate = new Map(this.state.leetcodeDaily.map((l) => [l.date, l]));

        const codingPairs: { self: number; measured: number }[] = [];
        const problemPairs: { self: number; measured: number }[] = [];

        for (const log of realLogs) {
          if (typeof log.codingHours === "number") {
            const wt = wtByDate.get(log.date);
            if (wt && wt.codingSeconds > 0) {
              codingPairs.push({ self: log.codingHours, measured: wt.codingSeconds / 3600 });
            }
          }
          if (typeof log.problemsSolved === "number") {
            const lc = lcByDate.get(log.date);
            if (lc && lc.daysSincePrevious === 1 && typeof lc.solvedToday === "number") {
              problemPairs.push({ self: log.problemsSolved, measured: lc.solvedToday });
            }
          }
        }

        const summarize = (pairs: { self: number; measured: number }[]) => {
          if (pairs.length < 5) {
            return { available: false, sampleSize: pairs.length, minDays: 5 };
          }
          const selfVals = pairs.map((p) => p.self);
          const measVals = pairs.map((p) => p.measured);
          const errs = pairs.map((p) => p.self - p.measured);
          const meanSelf = mean(selfVals) ?? 0;
          const meanMeasured = mean(measVals) ?? 0;
          const meanBias = mean(errs) ?? 0;
          const meanAbsoluteError = mean(errs.map(Math.abs)) ?? 0;
          const { r, n, p } = pearson(selfVals, measVals);
          const underpowered = n < MIN_PAIRS_FOR_CORRELATION;
          return {
            available: true,
            sampleSize: pairs.length,
            meanSelf,
            meanMeasured,
            meanBias,
            biasPercent: meanMeasured > 0 ? (meanBias / meanMeasured) * 100 : null,
            meanAbsoluteError,
            correlation: r,
            correlationSignificant: !underpowered && r !== null && p !== null && p < 0.05,
          };
        };

        return {
          windowDays: days,
          codingHours: summarize(codingPairs),
          problemsSolved: summarize(problemPairs),
        };
      }

      default:
        console.warn(`[devhabit local] Unhandled query: ${name}`);
        return null;
    }
  }

  async runMutation(name: string, args: Record<string, unknown> = {}): Promise<unknown> {
    switch (name) {
      case "users:setGithubUsername": {
        const trimmed = String(args["githubUsername"] ?? "").trim();
        if (!trimmed) throw new ConvexError("GitHub username cannot be empty");
        this.state.user = { ...this.state.user, githubUsername: trimmed };
        this.saveState();
        return null;
      }

      case "users:setWakatimeApiKey": {
        const trimmed = String(args["wakatimeApiKey"] ?? "").trim();
        if (!trimmed) throw new ConvexError("WakaTime API key cannot be empty");
        this.state.user = { ...this.state.user, wakatimeApiKey: trimmed };
        this.saveState();
        return null;
      }

      case "users:clearWakatimeApiKey": {
        const nextUser = { ...this.state.user };
        delete nextUser.wakatimeApiKey;
        this.state.user = nextUser;
        this.saveState();
        return null;
      }

      case "users:setLeetcodeUsername": {
        const trimmed = String(args["leetcodeUsername"] ?? "").trim();
        if (!trimmed) throw new ConvexError("LeetCode username cannot be empty");
        this.state.user = { ...this.state.user, leetcodeUsername: trimmed };
        this.saveState();
        return null;
      }

      case "users:clearLeetcodeUsername": {
        const nextUser = { ...this.state.user };
        delete nextUser.leetcodeUsername;
        this.state.user = nextUser;
        this.saveState();
        return null;
      }

      case "users:setGoals": {
        const limits = {
          codingHours: { min: 0, max: 24 },
          sleepHours: { min: 0, max: 24 },
          commits: { min: 0, max: 200 },
        } as const;
        const goals: { codingHours?: number; sleepHours?: number; commits?: number } = {
          ...(this.state.user.goals ?? {}),
        };
        for (const key of ["codingHours", "sleepHours", "commits"] as const) {
          const val = args[key];
          if (val === undefined) continue;
          if (val === null) {
            delete goals[key];
            continue;
          }
          const num = Number(val);
          if (!Number.isFinite(num) || num < limits[key].min || num > limits[key].max) {
            throw new ConvexError(
              `${key} goal must be between ${limits[key].min} and ${limits[key].max}`,
            );
          }
          goals[key] = num;
        }
        const nextUser = { ...this.state.user };
        if (Object.keys(goals).length > 0) {
          nextUser.goals = goals;
        } else {
          delete nextUser.goals;
        }
        this.state.user = nextUser;
        this.saveState();
        return null;
      }

      case "users:setTimezoneOffset": {
        const offset = Number(args["timezoneOffsetMinutes"]);
        if (!Number.isFinite(offset) || offset < -720 || offset > 840) {
          throw new ConvexError("Timezone offset out of range");
        }
        if (this.state.user.timezoneOffsetMinutes !== offset) {
          this.state.user = { ...this.state.user, timezoneOffsetMinutes: offset };
          this.saveState();
        }
        return null;
      }

      case "dailyLogs:saveDailyLog": {
        const date = String(args["date"] ?? "");
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
          throw new ConvexError("Date must be in YYYY-MM-DD format");
        }
        if (date > todayString()) {
          throw new ConvexError("Cannot log a day that hasn't happened yet");
        }
        const existingIdx = this.state.dailyLogs.findIndex((l) => l.date === date);
        const existing = existingIdx >= 0 ? this.state.dailyLogs[existingIdx] : undefined;
        const row: DailyLogDoc = {
          _id: existing?._id ?? `log_${date}`,
          userId: USER_ID,
          date,
          ...(typeof args["codingHours"] === "number"
            ? { codingHours: args["codingHours"] }
            : existing?.codingHours !== undefined
              ? { codingHours: existing.codingHours }
              : {}),
          sleepHours: Number(args["sleepHours"]),
          coffeeIntake: Number(args["coffeeIntake"]),
          aiToolUsageMinutes: Number(args["aiToolUsageMinutes"]),
          ...(typeof args["problemsSolved"] === "number"
            ? { problemsSolved: args["problemsSolved"] }
            : existing?.problemsSolved !== undefined
              ? { problemsSolved: existing.problemsSolved }
              : {}),
          taskDifficulty: Number(args["taskDifficulty"]),
          experienceLevel: Number(args["experienceLevel"]),
          programmingScore: Number(args["programmingScore"]),
          isSeeded: false,
          updatedAt: Date.now(),
        };

        if (existingIdx >= 0) {
          this.state.dailyLogs = this.state.dailyLogs.map((l, idx) =>
            idx === existingIdx ? row : l,
          );
          this.saveState();
          return { logId: row._id, created: false };
        }
        this.state.dailyLogs = [...this.state.dailyLogs, row];
        this.saveState();
        return { logId: row._id, created: true };
      }

      case "seed:generateSeedData": {
        const days = typeof args["days"] === "number" ? args["days"] : 90;
        const seed = typeof args["seed"] === "number" ? args["seed"] : 42;
        const overwriteReal = args["overwriteReal"] === true;
        const span = clamp(Math.floor(days), 1, 365);
        const endDate = todayString();
        const startDate = shiftDateString(endDate, -(span - 1));
        const rand = mulberry32(seed);
        const ghByDate = new Map(this.state.githubDaily.map((g) => [g.date, g]));
        const maxCommits = Math.max(1, ...this.state.githubDaily.map((g) => g.commits));
        const byDate = new Map(this.state.dailyLogs.map((l) => [l.date, l]));

        let written = 0;
        let skippedReal = 0;
        let linkedDays = 0;

        for (const date of dateRange(startDate, endDate)) {
          const existing = byDate.get(date);
          if (existing && existing.isSeeded !== true && !overwriteReal) {
            skippedReal++;
            continue;
          }
          const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
          const isWeekend = weekday === 0 || weekday === 6;
          const gh = ghByDate.get(date);
          const commits = gh?.commits ?? 0;
          if (gh) linkedDays++;
          const activity = Math.sqrt(Math.min(commits, maxCommits) / maxCommits);
          const sleepHours = clamp(7.1 + (rand() - 0.5) * 2.6 - activity * 0.7, 4, 10);
          const energy = clamp((sleepHours - 4) / 6 + (rand() - 0.5) * 0.4, 0, 1);
          const codingHours = clamp(
            (isWeekend ? 2.0 : 3.0) + activity * 3.4 + energy * 1.2 + (rand() + rand() - 1) * 4.4,
            0,
            14,
          );
          const taskDifficulty = Math.round(clamp(1 + rand() * 4, 1, 5));
          const coffeeIntake = Math.round(clamp(1 + (1 - energy) * 3 + rand(), 0, 8));
          const aiToolUsageMinutes = Math.round(clamp(codingHours * (8 + rand() * 20), 0, 600));
          const problemsSolved = Math.round(
            clamp(codingHours * (0.9 - taskDifficulty * 0.08) + (rand() - 0.5) * 2, 0, 25),
          );
          const programmingScore = Math.round(
            clamp(
              3.8 +
                energy * 2.8 +
                activity * 1.3 +
                (5 - taskDifficulty) * 0.3 +
                (rand() + rand() - 1) * 2.6,
              1,
              10,
            ),
          );

          byDate.set(date, {
            _id: existing?._id ?? `seed_${date}`,
            userId: USER_ID,
            date,
            codingHours: round(codingHours),
            sleepHours: round(sleepHours),
            coffeeIntake,
            aiToolUsageMinutes,
            problemsSolved,
            taskDifficulty,
            experienceLevel: 4,
            programmingScore,
            isSeeded: true,
            updatedAt: Date.now(),
          });
          written++;
        }

        this.state.dailyLogs = [...byDate.values()];
        this.saveState();
        return { startDate, endDate, written, skippedReal, seed, linkedDays, linkToGithub: true };
      }

      case "seed:clearSeedData": {
        const before = this.state.dailyLogs.length;
        this.state.dailyLogs = this.state.dailyLogs.filter((l) => l.isSeeded !== true);
        const deleted = before - this.state.dailyLogs.length;
        this.saveState();
        return { deleted };
      }

      default:
        console.warn(`[devhabit local] Unhandled mutation: ${name}`);
        return null;
    }
  }

  async runAction(name: string, args: Record<string, unknown> = {}): Promise<unknown> {
    switch (name) {
      case "burnout:getBurnoutAssessment": {
        const rule = this.computeBurnoutRisk();
        if (rule.score === null) {
          return { ...rule, headline: null, reasoning: null, suggestions: [] };
        }
        const topSignals = rule.components
          .filter((c) => c.available && c.risk > 0.15)
          .sort((a, b) => b.risk - a.risk)
          .slice(0, 2)
          .map((c) => c.label.toLowerCase());
        return {
          ...rule,
          headline:
            rule.level === "low"
              ? "Things look steady — no signs of strain in your recent activity."
              : rule.level === "moderate"
                ? "A few signals are drifting in a burnout-shaped direction."
                : "Several signals together point toward elevated burnout risk right now.",
          reasoning:
            topSignals.length > 0
              ? `Most of the movement is coming from ${topSignals.join(" and ")} compared to your previous 14-day window.`
              : "Sleep, coding hours, and commit cadence are all holding close to your prior two-week baseline.",
          suggestions:
            rule.level === "low"
              ? ["Keep your current sleep window steady and protect one lighter day this week."]
              : [
                  "Trim late-night sessions for the next 3–4 days to let sleep recover.",
                  "Batch smaller PR reviews earlier in the day rather than extending evening blocks.",
                ],
        };
      }

      case "weeklySummary:generateWeeklySummary": {
        const startDate = String(args["startDate"] ?? shiftDateString(todayString(), -6));
        const endDate = String(args["endDate"] ?? todayString());
        const dataset = this.buildDataset(startDate, endDate, true);
        if (dataset.length === 0) {
          throw new ConvexError(
            "No data in that range yet. Back-fill from GitHub or add a daily log first.",
          );
        }
        const selfDays = dataset.filter((r) => r.hasSelfReported);
        const ghDays = dataset.filter((r) => r.hasGithub);
        const avgOf = (rows: DatasetRowInternal[], key: string) => {
          const vals = rows.map((r) => r[key]).filter((v): v is number => typeof v === "number");
          if (vals.length === 0) return "n/a";
          return (mean(vals) ?? 0).toFixed(1);
        };
        const totalCommits = ghDays.reduce(
          (s, r) => s + (typeof r["commits"] === "number" ? (r["commits"] as number) : 0),
          0,
        );
        return (
          `Over ${startDate} to ${endDate}, you logged ${selfDays.length} self-reported day(s) and recorded ` +
          `${totalCommits} commit(s) across ${ghDays.length} GitHub day(s). ` +
          `Daily coding averaged ${avgOf(dataset, "codingHours")}h alongside ${avgOf(selfDays, "sleepHours")}h of sleep ` +
          `and ${avgOf(selfDays, "coffeeIntake")} cups of coffee. ` +
          `Consistency held steady — a good next check is keeping your evening cutoff predictable across mid-week days.`
        );
      }

      case "commitCoach:getCommitMessageFeedback": {
        if (!this.state.user.githubUsername) {
          throw new ConvexError("Link a GitHub username before requesting feedback.");
        }
        return {
          feedback:
            "Your recent commit messages are concise and mostly written in present-tense imperative form, which makes history easy to scan.\n\n" +
            '• "fix" → "fix: prevent duplicate date entries when editing a seeded log"\n' +
            '• "update styles" → "style: align correlation matrix cell padding on narrow screens"\n\n' +
            "What's working well: your feature commits consistently name the affected module up front.",
          messagesReviewed: 18,
        };
      }

      case "github:backfillCalendar": {
        const days = typeof args["days"] === "number" ? args["days"] : 365;
        const endDate = todayString();
        const startDate = shiftDateString(endDate, -(Math.min(days, 90) - 1));
        const activeDays = this.state.githubDaily.filter((g) => g.commits > 0).length;
        const totalCommits = this.state.githubDaily.reduce((s, g) => s + g.commits, 0);
        this.state.syncRuns = [
          {
            _id: `run_${Date.now()}`,
            userId: USER_ID,
            kind: "calendar",
            startDate,
            endDate,
            daysWritten: this.state.githubDaily.length,
            status: "ok",
            ranAt: Date.now(),
          },
          ...this.state.syncRuns,
        ];
        this.saveState();
        return {
          daysWritten: this.state.githubDaily.length,
          totalCommits,
          activeDays,
          startDate,
          endDate,
        };
      }

      case "github:syncCommitDetail": {
        const startDate = String(args["startDate"] ?? shiftDateString(todayString(), -29));
        const endDate = String(args["endDate"] ?? todayString());
        const inWindow = this.state.githubDaily.filter(
          (g) => g.date >= startDate && g.date <= endDate,
        );
        const commitsInspected = inWindow.reduce((s, g) => s + g.commits, 0);
        this.state.syncRuns = [
          {
            _id: `run_${Date.now()}`,
            userId: USER_ID,
            kind: "detailed",
            startDate,
            endDate,
            daysWritten: inWindow.length,
            status: "ok",
            ranAt: Date.now(),
          },
          ...this.state.syncRuns,
        ];
        this.saveState();
        return {
          commitsInspected,
          daysWritten: inWindow.length,
          truncated: false,
        };
      }

      case "github:syncRepoProfile": {
        const now = Date.now();
        this.state.githubRepos = this.state.githubRepos.map((r) => ({ ...r, fetchedAt: now }));
        this.saveState();
        return { reposWritten: this.state.githubRepos.length };
      }

      case "wakatime:syncRecent": {
        const days = typeof args["days"] === "number" ? args["days"] : 30;
        const endDate = todayString();
        const startDate = shiftDateString(endDate, -(days - 1));
        const rows = this.state.wakatimeDaily.filter(
          (w) => w.date >= startDate && w.date <= endDate,
        );
        const totalCodingHours = rows.reduce((s, w) => s + w.codingSeconds / 3600, 0);
        this.state.syncRuns = [
          {
            _id: `run_${Date.now()}`,
            userId: USER_ID,
            kind: "wakatime",
            startDate,
            endDate,
            daysWritten: rows.length,
            status: "ok",
            ranAt: Date.now(),
          },
          ...this.state.syncRuns,
        ];
        this.saveState();
        return {
          daysWritten: rows.length,
          totalCodingHours,
          startDate,
          endDate,
        };
      }

      case "leetcode:syncNow": {
        if (!this.state.user.leetcodeUsername) {
          throw new ConvexError("Set your LeetCode username in Settings first.");
        }
        const today = todayString();
        const sorted = [...this.state.leetcodeDaily].sort((a, b) => a.date.localeCompare(b.date));
        const latest = sorted.at(-1);
        const totalSolved = (latest?.totalSolved ?? 112) + (latest?.date === today ? 0 : 1);
        const solvedToday = latest ? Math.max(0, totalSolved - latest.totalSolved) : undefined;
        if (latest?.date !== today) {
          this.state.leetcodeDaily = [
            ...this.state.leetcodeDaily,
            {
              _id: `lc_${today}`,
              userId: USER_ID,
              date: today,
              totalSolved,
              easySolved: (latest?.easySolved ?? 58) + 1,
              mediumSolved: latest?.mediumSolved ?? 44,
              hardSolved: latest?.hardSolved ?? 10,
              ...(solvedToday !== undefined
                ? {
                    solvedToday,
                    easyToday: solvedToday,
                    mediumToday: 0,
                    hardToday: 0,
                    daysSincePrevious: 1,
                  }
                : {}),
              fetchedAt: Date.now(),
            },
          ];
          this.saveState();
        }
        return {
          totalSolved,
          ...(solvedToday !== undefined ? { solvedToday } : {}),
        };
      }

      default:
        console.warn(`[devhabit local] Unhandled action: ${name}`);
        return null;
    }
  }
}

export function createLocalConvexClient(engine = new LocalConvexEngine()): ConvexReactClient {
  const client = {
    address: "local://devhabit",
    url: "local://devhabit",
    setAuth(_fetchToken: unknown, onChange?: (isAuthenticated: boolean) => void) {
      onChange?.(true);
    },
    clearAuth() {
      // No-op in local mode
    },
    watchQuery(query: FunctionReference<"query">, args: Record<string, unknown> = {}) {
      const name = getFunctionName(query);
      return {
        onUpdate: (callback: () => void) => engine.subscribe(callback),
        localQueryResult: () => engine.runQuery(name, args),
        localQueryLogs: () => undefined,
        journal: () => undefined,
      };
    },
    mutation(mutation: FunctionReference<"mutation">, args: Record<string, unknown> = {}) {
      const name = getFunctionName(mutation);
      return engine.runMutation(name, args);
    },
    action(action: FunctionReference<"action">, args: Record<string, unknown> = {}) {
      const name = getFunctionName(action);
      return engine.runAction(name, args);
    },
    async close() {
      // No-op
    },
  };

  return client as unknown as ConvexReactClient;
}
