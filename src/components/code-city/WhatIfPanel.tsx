import { Button } from "@/components/ui/button";
import type { SimulationParams } from "./simulation";

export function WhatIfPanel({
  enabled,
  paused,
  kidLabels,
  params,
  onEnabled,
  onChange,
  onReset,
}: {
  enabled: boolean;
  paused: boolean;
  kidLabels: boolean;
  params: SimulationParams;
  onEnabled: (value: boolean) => void;
  onChange: (value: SimulationParams) => void;
  onReset: () => void;
}) {
  const sliders: {
    key: keyof SimulationParams;
    label: string;
    min: number;
    max: number;
    step: number;
    suffix: string;
  }[] = [
    {
      key: "reviewers",
      label: kidLabels ? "Buddy checkers" : "Reviewers",
      min: 1,
      max: 8,
      step: 1,
      suffix: "",
    },
    {
      key: "prSize",
      label: kidLabels ? "Size of each idea (lines)" : "Average PR size (lines)",
      min: 50,
      max: 800,
      step: 50,
      suffix: "",
    },
    { key: "teamSize", label: "Team size", min: 1, max: 24, step: 1, suffix: "" },
    {
      key: "bugFixFocus",
      label: kidLabels ? "Time spent fixing problems" : "Bug-fix focus",
      min: 0,
      max: 100,
      step: 5,
      suffix: "%",
    },
  ];
  return (
    <details className="rounded-xl border border-border bg-card p-4" open={enabled && !paused}>
      <summary className="min-h-11 cursor-pointer text-base font-semibold">
        What-if playground{" "}
        <span className="ml-2 text-xs font-normal text-muted-foreground">
          Simulation, not real measurement
        </span>
      </summary>
      <fieldset disabled={paused} className="mt-3 space-y-4 disabled:opacity-60">
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" checked={enabled} onChange={(e) => onEnabled(e.target.checked)} />
          {kidLabels ? "Try a different way of working" : "Enable simulation"}
        </label>
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {sliders.map((slider) => (
            <label key={slider.key} className="min-w-0 text-sm">
              <span className="flex items-center justify-between gap-2">
                {slider.label}
                <output className="tabular-nums font-semibold">
                  {params[slider.key]}
                  {slider.suffix}
                </output>
              </span>
              <input
                aria-label={slider.label}
                type="range"
                min={slider.min}
                max={slider.max}
                step={slider.step}
                value={params[slider.key]}
                onChange={(e) => {
                  onEnabled(true);
                  onChange({ ...params, [slider.key]: Number(e.target.value) });
                }}
                className="h-11 w-full accent-primary"
              />
            </label>
          ))}
        </div>
        <p className="max-w-3xl text-xs text-muted-foreground">
          More checkers shorten the queue. Bigger changes take longer to check. Fixing problems
          reduces risk but leaves less time for new work. These are simple teaching assumptions.
        </p>
        <Button variant="outline" className="min-h-11" onClick={onReset}>
          Reset to seeded data
        </Button>
      </fieldset>
      {paused && (
        <p role="status" className="text-sm text-muted-foreground">
          Playground paused during the tour. Touch or press a key to resume.
        </p>
      )}
    </details>
  );
}
