import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { Challenge } from "./challenges";
export function ChallengeHUD({
  challenge,
  progress,
  value,
  won,
  kidLabels,
  onNext,
}: {
  challenge: Challenge;
  progress: number;
  value: number;
  won: boolean;
  kidLabels: boolean;
  onNext: () => void;
}) {
  const [hint, setHint] = useState(false);
  return (
    <section aria-label="Shared challenge" className="rounded-lg border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold" role="status">
          {won ? "Team goal complete! " : ""}
          {kidLabels ? challenge.kidTitle : challenge.title}
        </p>
        <span className="text-xs tabular-nums">
          Current {value.toFixed(2)} · Goal {challenge.direction === "below" ? "≤" : "≥"}{" "}
          {challenge.target}
        </span>
      </div>
      <progress
        className="my-3 h-3 w-full accent-primary"
        aria-label="Challenge progress"
        max={100}
        value={progress}
      />
      <div className="flex items-center gap-3">
        <Button variant="outline" className="min-h-11" onClick={() => setHint((v) => !v)}>
          Hint
        </Button>
        {hint && <p className="text-sm text-muted-foreground">{challenge.hint}</p>}
        {won && (
          <Button className="min-h-11" onClick={onNext}>
            Next challenge
          </Button>
        )}
      </div>
    </section>
  );
}
