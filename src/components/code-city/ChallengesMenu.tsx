import { challenges } from "./challenges";
import { Button } from "@/components/ui/button";
export function ChallengesMenu({
  kidLabels,
  completed,
  onStart,
  onReset,
}: {
  kidLabels: boolean;
  completed: string[];
  onStart: (id: string) => void;
  onReset: () => void;
}) {
  return (
    <details className="rounded-xl border border-border bg-card p-4">
      <summary className="min-h-11 cursor-pointer font-semibold">
        Challenges · {completed.length}/{challenges.length} shared goals
      </summary>
      <div className="mt-2 flex flex-wrap gap-2">
        {challenges.map((challenge) => (
          <Button
            key={challenge.id}
            variant="outline"
            className="h-auto min-h-11 whitespace-normal text-left"
            onClick={() => onStart(challenge.id)}
          >
            {completed.includes(challenge.id) ? "Completed · " : ""}
            {kidLabels ? challenge.kidTitle : challenge.title}
          </Button>
        ))}
        <Button variant="ghost" className="min-h-11" onClick={onReset}>
          Reset progress
        </Button>
      </div>
    </details>
  );
}
