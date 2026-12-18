import { action } from "./_generated/server";
import { v, ConvexError } from "convex/values";
import { api } from "./_generated/api";
import { getAuthUserId } from "@convex-dev/auth/server";
import { generateText } from "./lib/llm.js";

// Strips the join bookkeeping and keeps provenance flags, so the model is told
// which numbers were measured and which were typed in.
function toPromptRows(rows) {
  return rows.map((row) => ({
    date: row.date,
    isSyntheticSeedData: row.isSeeded,
    measuredFromWakatime:
      row.codingHoursSource === "wakatime"
        ? { codingHours: row.codingHours, isSyntheticSeedData: row.seededSources.wakatime }
        : null,
    measuredFromLeetcode:
      row.problemsSolvedSource === "leetcode"
        ? { problemsSolved: row.problemsSolved, isSyntheticSeedData: row.seededSources.leetcode }
        : null,
    selfReported: row.hasSelfReported
      ? {
          codingHours: row.codingHoursSource === "self" ? row.codingHours : null,
          sleepHours: row.sleepHours ?? null,
          problemsSolved: row.problemsSolvedSource === "self" ? row.problemsSolved : null,
          isSyntheticSeedData: row.seededSources.self,
        }
      : null,
    legacySelfReportedCommits:
      row.githubDetailLevel === "migrated"
        ? { commits: row.commits, isSyntheticSeedData: row.seededSources.github }
        : null,
    measuredFromGithub:
      row.hasGithub && row.githubDetailLevel !== "migrated"
        ? {
            isSyntheticSeedData: row.seededSources.github,
            commits: row.commits,
            pullRequestsOpened: row.pullRequestsOpened,
            issuesOpened: row.issuesOpened,
            reviews: row.reviews,
            additions: row.additions,
            deletions: row.deletions,
            reposTouched: row.reposTouched,
            commitsByTimeOfDay: row.commitsByBucket,
          }
        : null,
  }));
}

function buildPrompt(rows, stats) {
  const hasSeeded = rows.some((r) => r.isSyntheticSeedData);

  return `You are analyzing one week of a software developer's tracked coding habits.

Use the daily records for attribution. Aggregates can combine multiple sources.
- selfReported and legacySelfReportedCommits are manual entries.
- measuredFromGithub covers recorded GitHub activity.
- measuredFromWakatime supplies coding hours and measuredFromLeetcode supplies practice counts. Each supersedes the corresponding manual figure for that day.
${hasSeeded ? "- Fields flagged isSyntheticSeedData are generated demo data. Explicitly label affected figures and aggregates as demo data." : ""}

Days may be missing from any source; a null means no data, not a zero.

Week's data as JSON:
${JSON.stringify(rows, null, 2)}

Descriptive summary of the same window:
${JSON.stringify(
  stats.map(({ key, n, mean, unit, missingDays }) => ({ key, n, mean, unit, missingDays })),
  null,
  2,
)}

Write a short, skimmable summary using this exact structure:
- Exactly 3 bullet points, each ONE short sentence (under 20 words).
- Mention manual and measured observations only when available. Never invent missing data.
- Start each line with "- ".
- No intro sentence, no closing summary line, no headers — just the 3 bullets.

You may point out a relationship between habits and output as an observation about this specific week only — never claim causation, never quote a correlation coefficient (the sample is far too small). If the data is too sparse to say anything meaningful, use the 3 bullets to say that plainly instead of speculating.`;
}

function buildMockSummary(rows) {
  const average = (pick, unit = "") => {
    const values = rows.map(pick).filter(Number.isFinite);
    if (!values.length) return "unavailable";
    const mean = values.reduce((sum, n) => sum + n, 0) / values.length;
    return mean.toFixed(1) + unit + " (" + values.length + " days)";
  };
  const demo = rows.some((row) => row.isSyntheticSeedData) ? " · Includes demo data" : "";
  return [
    "- Daily averages from available records" + demo,
    "- Coding time: " +
      average((r) => r.measuredFromWakatime?.codingHours ?? r.selfReported?.codingHours, "h") +
      " (WakaTime first, then manual logs). Sleep: " +
      average((r) => r.selfReported?.sleepHours, "h"),
    "- GitHub commits: " +
      average((r) => r.measuredFromGithub?.commits) +
      ". Problems solved: " +
      average((r) => r.measuredFromLeetcode?.problemsSolved ?? r.selfReported?.problemsSolved),
  ].join("\n");
}

export const generateWeeklySummary = action({
  args: {
    startDate: v.string(),
    endDate: v.string(),
  },
  handler: async (ctx, { startDate, endDate }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Not signed in");
    }

    const [dataset, stats] = await Promise.all([
      ctx.runQuery(api.analytics.getDataset, { startDate, endDate }),
      ctx.runQuery(api.analytics.getDescriptiveStats, { startDate, endDate }),
    ]);

    if (dataset.length === 0) {
      throw new ConvexError(
        "No data in that range yet. Back-fill from GitHub or add a daily log first.",
      );
    }

    const rows = toPromptRows(dataset);
    const result = await generateText({
      prompt: buildPrompt(rows, stats.rows),
      maxTokens: 1024,
      label: "summarize this data",
    });
    if (!result) {
      return buildMockSummary(rows);
    }

    if (rows.some((row) => row.isSyntheticSeedData) && !/demo data/i.test(result.text)) {
      return "Includes demo data.\n" + result.text;
    }
    return result.text;
  },
});
