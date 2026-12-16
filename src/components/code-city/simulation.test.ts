import { describe, expect, it } from "vitest";
import { simulate, defaultParams } from "./simulation";
import type { SimulationBase } from "./simulation";
import { challenges, challengeProgress } from "./challenges";
const base: SimulationBase = {
  teamSize: 8,
  modules: [
    {
      id: "auth",
      name: "convex/auth",
      cycleHours: 24,
      reviewWaitHours: 10,
      bugDensity: 0.6,
      throughput: 5,
    },
  ],
};
describe("what-if teaching model", () => {
  it("preserves baseline under neutral settings without mutating inputs", () => {
    const snapshot = JSON.stringify(base);
    expect(simulate(base, defaultParams(8))).toEqual(base.modules);
    expect(JSON.stringify(base)).toBe(snapshot);
  });
  it("reduces wait as reviewers increase", () => {
    expect(simulate(base, { ...defaultParams(8), reviewers: 8 })[0]!.reviewWaitHours).toBeLessThan(
      simulate(base, defaultParams(8))[0]!.reviewWaitHours,
    );
  });
  it("makes large PRs slower and riskier", () => {
    const small = simulate(base, { ...defaultParams(8), prSize: 50 })[0]!;
    const large = simulate(base, { ...defaultParams(8), prSize: 800 })[0]!;
    expect(large.cycleHours).toBeGreaterThan(small.cycleHours);
    expect(large.bugDensity).toBeGreaterThan(small.bugDensity);
  });
  it("reduces defects but reserves delivery capacity for fixes", () => {
    const fixed = simulate(base, { ...defaultParams(8), bugFixFocus: 100 })[0]!;
    expect(fixed.bugDensity).toBeLessThan(base.modules[0]!.bugDensity);
    expect(fixed.throughput).toBeLessThan(base.modules[0]!.throughput);
  });
  it("returns bounded finite outputs for malformed slider values and empty cities", () => {
    expect(simulate({ teamSize: 0, modules: [] }, defaultParams(1))).toEqual([]);
    const result = simulate(base, {
      teamSize: NaN,
      reviewers: Infinity,
      prSize: -1,
      bugFixFocus: 200,
    })[0]!;
    expect(
      [result.reviewWaitHours, result.cycleHours, result.bugDensity, result.throughput].every(
        Number.isFinite,
      ),
    ).toBe(true);
    expect(result.bugDensity).toBeGreaterThanOrEqual(0);
    expect(result.bugDensity).toBeLessThanOrEqual(1);
  });
});
describe("shared challenge completion", () => {
  it("measures partial progress and completes only at the threshold", () => {
    const challenge = challenges[0]!;
    expect(challengeProgress(challenge, base.modules, base.modules).progress).toBe(0);
    const mid = [{ ...base.modules[0]!, reviewWaitHours: 7 }];
    expect(challengeProgress(challenge, base.modules, mid).progress).toBe(50);
    expect(challengeProgress(challenge, base.modules, mid).complete).toBe(false);
    expect(
      challengeProgress(challenge, base.modules, [{ ...mid[0]!, reviewWaitHours: 4 }]).complete,
    ).toBe(true);
  });
  it("uses the named module and rejects missing data", () => {
    const challenge = challenges[1]!;
    expect(
      challengeProgress(challenge, base.modules, [{ ...base.modules[0]!, bugDensity: 0.18 }])
        .complete,
    ).toBe(true);
    expect(challengeProgress(challenge, base.modules, []).complete).toBe(false);
  });
  it("allows every shipped challenge to be solved with the available sliders", () => {
    for (const challenge of challenges) {
      const predictions = simulate(base, {
        reviewers: 8,
        teamSize: 24,
        prSize: 50,
        bugFixFocus: challenge.metric === "throughput" ? 0 : 100,
      });
      expect(challengeProgress(challenge, base.modules, predictions).complete).toBe(true);
    }
  });
});
