import { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import type { DataQuality } from "@/lib/analytics-types";

export function FlaggedValues({ values }: { values: DataQuality["outliers"] }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const sorted = [...values].sort(
    (a, b) => b.date.localeCompare(a.date) || a.label.localeCompare(b.label),
  );
  return (
    <section>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((value) => !value)}
        className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg text-left font-medium focus-visible:outline-2 focus-visible:outline-ring"
      >
        <span>Flagged values ({values.length})</span>
        <ChevronDown
          aria-hidden
          className={`size-4 transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`}
        />
      </button>
      <p className="text-sm text-muted-foreground">
        Outside expected bounds; values are kept for review.
      </p>
      <div id={id} hidden={!open} className="mt-3 overflow-x-auto">
        {values.length === 0 ? (
          <p className="py-3 text-sm text-muted-foreground">No flagged values in this range.</p>
        ) : (
          <table className="analytics-table w-full text-left text-sm">
            <caption className="sr-only">Flagged values, newest date first</caption>
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Field</th>
                <th scope="col" className="text-right">
                  Value
                </th>
                <th scope="col" className="text-right">
                  Allowed bound
                </th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((value, index) => (
                <tr key={`${value.date}-${value.key}-${index}`}>
                  <td className="whitespace-nowrap">{value.date}</td>
                  <th scope="row" className="font-normal">
                    {value.label}
                  </th>
                  <td className="stat-num text-right">{value.value}</td>
                  <td className="stat-num whitespace-nowrap text-right">
                    {value.reason.startsWith("below") ? "≥" : "≤"} {value.bound}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
