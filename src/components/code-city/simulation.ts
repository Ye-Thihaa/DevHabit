export type SimulationParams = {
  reviewers: number;
  prSize: number;
  teamSize: number;
  bugFixFocus: number;
};
export type ModulePrediction = {
  id: string;
  name: string;
  cycleHours: number;
  reviewWaitHours: number;
  bugDensity: number;
  throughput: number;
};
export type SimulationBase = { teamSize: number; modules: ModulePrediction[] };
export const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, Number.isFinite(value) ? value : min));
export function defaultParams(teamSize: number): SimulationParams {
  return { reviewers: 2, prSize: 200, teamSize: Math.max(1, teamSize), bugFixFocus: 0 };
}

/** Educational model, not an empirical forecast. Baseline assumes two reviewers,
 * 200-line PRs and zero dedicated bug-fix focus. Wait grows quadratically with
 * work per reviewer (a queueing-style approximation, not an actual queue model).
 * More fix time reduces bug density but reserves some delivery capacity.
 * Neutral parameters reproduce the baseline exactly; all outputs remain bounded.
 */
export function simulate(base: SimulationBase, input: SimulationParams): ModulePrediction[] {
  const reviewers = clamp(input.reviewers, 1, 8) / 2;
  const size = clamp(input.prSize, 50, 800) / 200;
  const team = clamp(input.teamSize, 1, 24) / Math.max(1, base.teamSize);
  const focus = clamp(input.bugFixFocus, 0, 100) / 100;
  const load = (team * Math.sqrt(size)) / reviewers;
  return base.modules.map((module) => {
    const reviewWaitHours = clamp(module.reviewWaitHours * load ** 2, 0.05, 240);
    return {
      ...module,
      reviewWaitHours,
      cycleHours: clamp(
        (Math.max(0.1, module.cycleHours - module.reviewWaitHours) * Math.sqrt(size)) /
          Math.sqrt(team) +
          reviewWaitHours,
        0.1,
        720,
      ),
      bugDensity: clamp(
        (module.bugDensity * Math.sqrt(size) * (1 - focus * 0.75)) / (0.8 + reviewers * 0.2),
        0,
        1,
      ),
      throughput: clamp(
        ((module.throughput * Math.min(team, reviewers)) / size ** 0.35) * (1 - focus * 0.25),
        0,
        10000,
      ),
    };
  });
}
export function averageMetrics(modules: ModulePrediction[]) {
  const count = Math.max(1, modules.length);
  return {
    cycleHours: modules.reduce((s, m) => s + m.cycleHours, 0) / count,
    reviewWaitHours: modules.reduce((s, m) => s + m.reviewWaitHours, 0) / count,
    bugDensity: modules.reduce((s, m) => s + m.bugDensity, 0) / count,
    throughput: modules.reduce((s, m) => s + m.throughput, 0) / count,
  };
}
