import { averageMetrics, clamp } from "./simulation";
import type { ModulePrediction } from "./simulation";
export type Challenge = {
  id: string;
  title: string;
  kidTitle: string;
  hint: string;
  metric: "reviewWaitHours" | "cycleHours" | "bugDensity" | "throughput";
  target: number;
  direction: "below" | "above";
  moduleName?: string;
};
export const challenges: Challenge[] = [
  {
    id: "queue",
    title: "Cut review wait to 4 hours",
    kidTitle: "Help ideas escape the waiting room",
    hint: "Try more reviewers and smaller changes.",
    metric: "reviewWaitHours",
    target: 4,
    direction: "below",
  },
  {
    id: "auth",
    title: "Bring Auth bug density below 0.18",
    kidTitle: "Make the sign-in neighborhood calmer",
    hint: "Increase bug-fix focus, then try smaller changes.",
    metric: "bugDensity",
    target: 0.18,
    direction: "below",
    moduleName: "convex/auth",
  },
  {
    id: "delivery",
    title: "Finish 8 PRs per module per week",
    kidTitle: "Finish eight ideas in each neighborhood",
    hint: "Add teammates and enough reviewers to help them.",
    metric: "throughput",
    target: 8,
    direction: "above",
  },
  {
    id: "cycle",
    title: "Bring cycle time under 10 hours",
    kidTitle: "Get an idea home in ten hours",
    hint: "Small ideas and a balanced team move faster.",
    metric: "cycleHours",
    target: 10,
    direction: "below",
  },
  {
    id: "care",
    title: "Bring average bug density below 0.15",
    kidTitle: "Give every neighborhood some care",
    hint: "Spend more time fixing problems; more buddy checks help too.",
    metric: "bugDensity",
    target: 0.15,
    direction: "below",
  },
];
export function challengeProgress(
  challenge: Challenge,
  baseline: ModulePrediction[],
  predicted: ModulePrediction[],
) {
  const getValue = (items: ModulePrediction[]) =>
    challenge.moduleName
      ? items.find((m) => m.name === challenge.moduleName)?.[challenge.metric]
      : averageMetrics(items)[challenge.metric];
  const start = getValue(baseline);
  const current = getValue(predicted);
  if (start === undefined || current === undefined || !predicted.length)
    return { value: 0, progress: 0, complete: false };
  const complete =
    challenge.direction === "below" ? current <= challenge.target : current >= challenge.target;
  const denominator =
    challenge.direction === "below" ? start - challenge.target : challenge.target - start;
  const moved = challenge.direction === "below" ? start - current : current - start;
  return {
    value: current,
    complete,
    progress: complete ? 100 : denominator <= 0 ? 0 : clamp((moved / denominator) * 100, 0, 99),
  };
}
