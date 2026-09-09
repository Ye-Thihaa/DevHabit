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
    selfReported: row.hasSelfReported
      ? {
          codingHours: row.codingHours,
          sleepHours: row.sleepHours,
          coffeeIntake: row.coffeeIntake,
          aiToolUsageMinutes: row.aiToolUsageMinutes,
          problemsSolved: row.problemsSolved,
          taskDifficulty: row.taskDifficulty,
          experienceLevel: row.experienceLevel,
          programmingScore: row.programmingScore,
          isSyntheticSeedData: row.isSeeded,
        }
      : null,
    measuredFromGithub: row.hasGithub
      ? {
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
  const hasSeeded = rows.some((r) => r.selfReported?.isSyntheticSeedData === true);

  return `You are analyzing one week of a software developer's tracked coding habits.

The data has two provenances and you must respect the difference:
- "selfReported" fields (sleep, coding hours, coffee, task difficulty, etc.) were typed in by the developer.
- "measuredFromGithub" fields came from the GitHub API — objective, but only covers work that reached GitHub.
${hasSeeded ? '- Some rows are flagged isSyntheticSeedData: true — that is GENERATED DEMO DATA, not a real observation.' : ""}

Days may be missing on either side; a null means no data, not a zero.

Week's data as JSON:
${JSON.stringify(rows, null, 2)}

Descriptive summary of the same window:
${JSON.stringify(stats, null, 2)}

Write a short, skimmable summary using this exact structure:
- Exactly 3 bullet points, each ONE short sentence (under 20 words).
- Cover both sides: at least one bullet should reference self-reported habits (sleep/coding hours/coffee/etc.) and at least one should reference the measured GitHub numbers.
${hasSeeded ? '- If a bullet draws on self-reported data, note in that same bullet that it is demo data (a few words, e.g. "(demo data)") — don\'t write a separate disclaimer sentence.' : ""}
- Start each line with "- ".
- No intro sentence, no closing summary line, no headers — just the 3 bullets.

You may point out a relationship between habits and output as an observation about this specific week only — never claim causation, never quote a correlation coefficient (the sample is far too small). If the data is too sparse to say anything meaningful, use the 3 bullets to say that plainly instead of speculating.`;
}

function buildMockSummary(rows) {
  const withSelf = rows.filter((r) => r.selfReported);
  const withGh = rows.filter((r) => r.measuredFromGithub);
  const hasSeeded = withSelf.some((r) => r.selfReported.isSyntheticSeedData === true);
  const avg = (list, pick) => {
    const values = list.map(pick).filter((v) => typeof v === "number");
    if (values.length === 0) return "n/a";
    return (values.reduce((a, b) => a + b, 0) / values.length).toFixed(1);
  };

  const demoTag = hasSeeded ? " (demo data)" : "";

  return [
    "- [Mock summary — set ANTHROPIC_API_KEY or GROQ_API_KEY for a real AI-generated one]",
    `- Avg ${avg(withSelf, (r) => r.selfReported.codingHours)}h coding, ${avg(withSelf, (r) => r.selfReported.sleepHours)}h sleep/day${demoTag}`,
    `- Avg ${avg(withGh, (r) => r.measuredFromGithub.commits)} commits/day across ${withGh.length} measured day(s)`,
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

    return result.text;
  },
});
