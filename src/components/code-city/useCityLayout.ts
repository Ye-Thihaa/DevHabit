import { hierarchy } from "d3-hierarchy";
import { scaleLinear } from "d3-scale";
import { useMemo } from "react";

import type { CodeCityData, ColorMetric, HeightMetric, ModuleNode } from "./types";

export type CityBuilding = ModuleNode & {
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  color: string;
  hotspot: boolean;
};

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

type LayoutTreeNode = {
  kind: "root" | "repo" | "module";
  children?: LayoutTreeNode[];
  module?: ModuleNode;
};

export function useCityLayout(
  data: CodeCityData,
  heightMetric: HeightMetric,
  colorMetric: ColorMetric,
  weekIndex: number,
  rangeWeeks: number,
): CityBuilding[] {
  return useMemo(() => {
    const tree: LayoutTreeNode = {
      kind: "root",
      children: data.repos.map((repo) => ({
        kind: "repo",
        children: repo.modules.map((module) => ({ kind: "module", module })),
      })),
    };
    const root = hierarchy<LayoutTreeNode>(tree);
    const modules = root.leaves().flatMap((node) => (node.data.module ? [node.data.module] : []));
    const visibleWeeks = data.weeks.slice(-rangeWeeks);
    const columns = Math.ceil(Math.sqrt(modules.length));
    const maxLines = Math.max(...modules.map((module) => module.linesChanged));
    const maxComplexity = Math.max(...modules.map((module) => module.complexity));
    const maxChurn = Math.max(
      ...modules.map((module) =>
        module.commitsByWeek.reduce((sum, bucket) => sum + bucket.value, 0),
      ),
    );
    const timelineWeeks = data.weeks.slice(-rangeWeeks);
    const selectedWeek = timelineWeeks[clamp(weekIndex, 0, Math.max(0, timelineWeeks.length - 1))];
    const maxSelectedActivity = Math.max(
      1,
      ...modules.map(
        (module) =>
          module.commitsByWeek.find((bucket) => bucket.weekStart === selectedWeek)?.value ?? 0,
      ),
    );
    const heightScale = scaleLinear()
      .domain([0, heightMetric === "linesChanged" ? maxLines : maxComplexity])
      .range([0.8, 7.2]);
    const coverageScale = scaleLinear<string>()
      .domain([0, 0.5, 1])
      .range(["#f97316", "#facc15", "#38bdf8"]);
    const bugScale = scaleLinear<string>()
      .domain([0, 0.5, 1])
      .range(["#22d3ee", "#a78bfa", "#fb7185"]);

    return modules.map((module, index) => {
      const row = Math.floor(index / columns);
      const column = index % columns;
      const width = clamp(1 + Math.sqrt(module.fileCount) * 0.18, 1.25, 2.2);
      const depth = clamp(1 + Math.sqrt(module.fileCount) * 0.18, 1.25, 2.2);
      const weeklyChurn = module.commitsByWeek
        .filter((bucket) => visibleWeeks.includes(bucket.weekStart))
        .reduce((sum, bucket) => sum + bucket.value, 0);
      const baseValue = heightMetric === "linesChanged" ? module.linesChanged : module.complexity;
      const selectedActivity =
        module.commitsByWeek.find((bucket) => bucket.weekStart === selectedWeek)?.value ?? 0;
      const activityFactor = 0.62 + (selectedActivity / maxSelectedActivity) * 0.48;
      const normalizedChurn = maxChurn === 0 ? 0 : weeklyChurn / maxChurn;
      return {
        ...module,
        x: (column - columns / 2) * 2.9,
        z: (row - Math.ceil(modules.length / columns) / 2) * 2.9,
        width,
        depth,
        height: heightScale(baseValue) * activityFactor,
        color:
          colorMetric === "testCoverage"
            ? coverageScale(module.testCoverage)
            : bugScale(module.bugDensity),
        hotspot: module.bugDensity > 0.52 && normalizedChurn > 0.45,
      };
    });
  }, [colorMetric, data.repos, data.weeks, heightMetric, rangeWeeks, weekIndex]);
}
