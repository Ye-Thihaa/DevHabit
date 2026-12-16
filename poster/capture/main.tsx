import { createRoot } from "react-dom/client";
import { TrendsCard } from "../../src/components/dashboard/trends-card";
import { captureRows } from "./fixtures";
import { posterCopy as copy } from "../copy";
import "../../src/styles.css";
import "./capture.css";

const lastWeek = captureRows.slice(-7);

export function Capture() {
  return (
    <main id="dashboard-capture" className="capture-dashboard">
      <div className="capture-stats">
        {copy.screenshot.stats.map((stat) => (
          <div key={stat.label}>
            <p>
              {stat.label} · {copy.screenshot.statPeriod}
            </p>
            <strong>
              {lastWeek
                .reduce((sum, row) => sum + row[stat.key], 0)
                .toLocaleString(undefined, { maximumFractionDigits: 1 })}
            </strong>
          </div>
        ))}
      </div>
      <div className="capture-grid">
        <TrendsCard range={90} />
        <div className="capture-date-range" aria-label={copy.screenshot.window}>
          {[0, 22, 44, 66, 89].map((index) => (
            <span key={index}>{captureRows[index]!.date.slice(5)}</span>
          ))}
        </div>
      </div>
    </main>
  );
}
const root = document.getElementById("capture-root");
if (!root) throw new Error("Missing poster capture root");
createRoot(root).render(<Capture />);
