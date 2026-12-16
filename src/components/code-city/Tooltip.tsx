import type { CityBuilding } from "./useCityLayout";

type TooltipProps = {
  building: CityBuilding;
  x: number;
  y: number;
};

export function Tooltip({ building, x, y }: TooltipProps) {
  return (
    <div
      className="pointer-events-none absolute z-10 w-56 rounded-lg border border-border bg-popover/95 p-3 text-xs text-popover-foreground shadow-elevated backdrop-blur"
      style={{ left: Math.min(x + 14, 500), top: Math.max(12, y - 12) }}
      role="tooltip"
    >
      <p className="font-medium">
        {building.repoId} / {building.name}
      </p>
      <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-muted-foreground">
        <dt>Lines changed</dt>
        <dd className="stat-num text-right text-foreground">
          {building.linesChanged.toLocaleString()}
        </dd>
        <dt>Complexity</dt>
        <dd className="stat-num text-right text-foreground">{building.complexity.toFixed(1)}</dd>
        <dt>Coverage</dt>
        <dd className="stat-num text-right text-foreground">
          {Math.round(building.testCoverage * 100)}%
        </dd>
        <dt>Bug density</dt>
        <dd className="stat-num text-right text-foreground">{building.bugDensity.toFixed(2)}</dd>
      </dl>
    </div>
  );
}
