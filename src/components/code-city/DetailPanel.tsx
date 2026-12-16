import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import type { CityBuilding } from "./useCityLayout";

type DetailPanelProps = {
  building: CityBuilding | null;
  onClose: () => void;
};

export function DetailPanel({ building, onClose }: DetailPanelProps) {
  if (!building) {
    return (
      <aside className="rounded-xl border border-dashed border-border bg-card/60 p-5 text-sm text-muted-foreground">
        Select a building to inspect exact module metrics and weekly commits.
      </aside>
    );
  }

  return (
    <aside
      className="space-y-5 rounded-xl border border-border bg-card p-5 shadow-card"
      aria-label={`${building.name} module details`}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="font-mono text-xs text-muted-foreground">{building.repoId}</p>
          <h2 className="truncate text-lg font-semibold">{building.name}</h2>
        </div>
        <button
          type="button"
          className="min-h-11 min-w-11 text-xs text-muted-foreground hover:text-foreground"
          onClick={onClose}
          aria-label="Close module details"
        >
          Close
        </button>
      </div>
      <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
        <Metric label="Lines changed" value={building.linesChanged.toLocaleString()} />
        <Metric label="Complexity" value={building.complexity.toFixed(1)} />
        <Metric label="Test coverage" value={`${Math.round(building.testCoverage * 100)}%`} />
        <Metric label="Bug density" value={building.bugDensity.toFixed(2)} />
        <Metric label="Files" value={String(building.fileCount)} />
      </div>
      <div>
        <h3 className="mb-2 text-sm font-medium">Commits by week</h3>
        <div className="h-40 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={building.commitsByWeek}
              margin={{ top: 4, right: 8, bottom: 0, left: -24 }}
            >
              <XAxis
                dataKey="weekStart"
                tick={{ fontSize: 10 }}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fontSize: 10 }}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip
                contentStyle={{
                  background: "var(--color-popover)",
                  borderColor: "var(--color-border)",
                  borderRadius: 8,
                  fontSize: 12,
                }}
              />
              <Line
                type="monotone"
                dataKey="value"
                stroke="var(--color-primary)"
                strokeWidth={2}
                dot={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
      <div>
        <h3 className="mb-2 text-sm font-medium">Top contributors</h3>
        <div className="flex flex-wrap gap-2">
          {building.topContributors.map((contributor) => (
            <span
              key={contributor}
              className="rounded-full border border-border px-2.5 py-1 text-xs text-muted-foreground"
            >
              {contributor}
            </span>
          ))}
        </div>
      </div>
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full min-w-[360px] text-xs">
          <caption className="sr-only">Exact weekly commit values for {building.name}</caption>
          <thead className="bg-muted/40 text-left text-muted-foreground">
            <tr>
              <th className="px-3 py-2 font-medium">Week</th>
              <th className="px-3 py-2 text-right font-medium">Commits</th>
            </tr>
          </thead>
          <tbody>
            {building.commitsByWeek.map((bucket) => (
              <tr key={bucket.weekStart} className="border-t border-border">
                <td className="px-3 py-2 font-mono">{bucket.weekStart}</td>
                <td className="px-3 py-2 text-right font-mono">{bucket.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </aside>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border bg-muted/30 px-3 py-2">
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p className="stat-num mt-1 font-medium">{value}</p>
    </div>
  );
}
