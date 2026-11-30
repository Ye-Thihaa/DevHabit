import type { ColorMetric } from "./types";

export function Legend({ colorMetric }: { colorMetric: ColorMetric }) {
  const label = colorMetric === "testCoverage" ? "Test coverage" : "Bug density";
  return (
    <div
      className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-card/70 px-3 py-2 text-xs text-muted-foreground"
      aria-label={`${label} legend`}
    >
      <span className="font-medium text-foreground">{label}</span>
      <span
        className="h-2 w-32 rounded-full bg-gradient-to-r from-cyan-400 via-yellow-400 to-rose-400"
        aria-hidden="true"
      />
      <span>{colorMetric === "testCoverage" ? "lower" : "lower risk"}</span>
      <span>{colorMetric === "testCoverage" ? "higher" : "higher risk"}</span>
      <span className="inline-flex items-center gap-1.5">
        <span
          className="size-2 rounded-full bg-rose-400 shadow-[0_0_8px_currentColor]"
          aria-hidden="true"
        />
        hotspot
      </span>
    </div>
  );
}
