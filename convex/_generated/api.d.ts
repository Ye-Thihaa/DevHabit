/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as accuracy from "../accuracy.js";
import type * as achievements from "../achievements.js";
import type * as analytics from "../analytics.js";
import type * as auth from "../auth.js";
import type * as burnout from "../burnout.js";
import type * as burnoutHistory from "../burnoutHistory.js";
import type * as checkIns from "../checkIns.js";
import type * as commitCoach from "../commitCoach.js";
import type * as connections from "../connections.js";
import type * as crons from "../crons.js";
import type * as dailyLogs from "../dailyLogs.js";
import type * as github from "../github.js";
import type * as githubCollaborators from "../githubCollaborators.js";
import type * as home from "../home.js";
import type * as http from "../http.js";
import type * as leetcode from "../leetcode.js";
import type * as lib_commitFiles from "../lib/commitFiles.js";
import type * as lib_connectionHealth from "../lib/connectionHealth.js";
import type * as lib_email from "../lib/email.js";
import type * as lib_fields from "../lib/fields.js";
import type * as lib_githubRepo from "../lib/githubRepo.js";
import type * as lib_llm from "../lib/llm.js";
import type * as lib_localDay from "../lib/localDay.js";
import type * as lib_siteUrl from "../lib/siteUrl.js";
import type * as lib_stats from "../lib/stats.js";
import type * as lib_thresholds from "../lib/thresholds.js";
import type * as maintenance from "../maintenance.js";
import type * as migrations from "../migrations.js";
import type * as predictions from "../predictions.js";
import type * as profile from "../profile.js";
import type * as retiredHabits from "../retiredHabits.js";
import type * as seed from "../seed.js";
import type * as seedAdmin from "../seedAdmin.js";
import type * as streaks from "../streaks.js";
import type * as teams from "../teams.js";
import type * as users from "../users.js";
import type * as wakatime from "../wakatime.js";
import type * as weeklySummary from "../weeklySummary.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  accuracy: typeof accuracy;
  achievements: typeof achievements;
  analytics: typeof analytics;
  auth: typeof auth;
  burnout: typeof burnout;
  burnoutHistory: typeof burnoutHistory;
  checkIns: typeof checkIns;
  commitCoach: typeof commitCoach;
  connections: typeof connections;
  crons: typeof crons;
  dailyLogs: typeof dailyLogs;
  github: typeof github;
  githubCollaborators: typeof githubCollaborators;
  home: typeof home;
  http: typeof http;
  leetcode: typeof leetcode;
  "lib/commitFiles": typeof lib_commitFiles;
  "lib/connectionHealth": typeof lib_connectionHealth;
  "lib/email": typeof lib_email;
  "lib/fields": typeof lib_fields;
  "lib/githubRepo": typeof lib_githubRepo;
  "lib/llm": typeof lib_llm;
  "lib/localDay": typeof lib_localDay;
  "lib/siteUrl": typeof lib_siteUrl;
  "lib/stats": typeof lib_stats;
  "lib/thresholds": typeof lib_thresholds;
  maintenance: typeof maintenance;
  migrations: typeof migrations;
  predictions: typeof predictions;
  profile: typeof profile;
  retiredHabits: typeof retiredHabits;
  seed: typeof seed;
  seedAdmin: typeof seedAdmin;
  streaks: typeof streaks;
  teams: typeof teams;
  users: typeof users;
  wakatime: typeof wakatime;
  weeklySummary: typeof weeklySummary;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
