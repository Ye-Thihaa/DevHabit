import { averageMetrics } from "./simulation";
import type { ModulePrediction } from "./simulation";
export function ComparisonStrip({
  before,
  after,
  kidLabels,
}: {
  before: ModulePrediction[];
  after: ModulePrediction[];
  kidLabels: boolean;
}) {
  const baseline = averageMetrics(before);
  const predicted = averageMetrics(after);
  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full min-w-[540px] text-left text-xs tabular-nums">
        <caption className="p-2 text-left text-xs text-muted-foreground">
          Simulation, not real measurement · averages per project part
        </caption>
        <thead>
          <tr>
            {[
              "",
              kidLabels ? "Time to finish (h)" : "Cycle time (h)",
              kidLabels ? "Waiting for a buddy (h)" : "Review wait (h)",
              kidLabels ? "Problem density" : "Bug density",
              kidLabels ? "Ideas finished / week" : "PR throughput / week",
            ].map((text) => (
              <th scope="col" key={text} className="p-2">
                {text}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[
            { name: "Seeded baseline", value: baseline },
            { name: "Simulated", value: predicted },
          ].map(({ name, value }) => {
            return (
              <tr key={name} className="border-t border-border">
                <th scope="row" className="p-2">
                  {name}
                </th>
                {[value.cycleHours, value.reviewWaitHours, value.bugDensity, value.throughput].map(
                  (n, i) => (
                    <td key={i} className="p-2">
                      {n.toFixed(2)}
                    </td>
                  ),
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
