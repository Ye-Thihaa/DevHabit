import { useState, type FormEvent } from "react";
import { useMutation } from "convex/react";
import { ConvexError } from "convex/values";
import { Loader2 } from "lucide-react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { CHECK_IN_MAX_LENGTH, type TeamCheckIn } from "@/lib/team-check-ins";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";

const QUESTIONS = [
  { key: "workingOn", label: "Working on", placeholder: "Improving the login page" },
  { key: "blockedBy", label: "Blocked by", placeholder: "Leave blank if nothing is blocking you" },
  { key: "needHelp", label: "Need help with", placeholder: "Leave blank if you do not need help" },
] as const;

export function CheckInForm({
  teamId,
  teamName,
  existing,
  onClose,
  onSaved,
}: {
  teamId: Id<"teams">;
  teamName: string;
  existing: TeamCheckIn | undefined;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const save = useMutation(api.checkIns.save);
  const remove = useMutation(api.checkIns.removeMine);
  const [answers, setAnswers] = useState({
    workingOn: existing?.workingOn ?? "",
    blockedBy: existing?.blockedBy ?? "",
    needHelp: existing?.needHelp ?? "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await save({ teamId, ...answers });
      onSaved("Check-in shared with your team.");
    } catch (err) {
      setError(
        err instanceof ConvexError && typeof err.data === "string"
          ? err.data
          : "Could not save your check-in. Your draft is still here; try again.",
      );
    } finally {
      setBusy(false);
    }
  };
  const removeMine = async () => {
    setBusy(true);
    setError(null);
    try {
      await remove({ teamId });
      onSaved("Your check-in was removed.");
    } catch (err) {
      setError(
        err instanceof ConvexError && typeof err.data === "string"
          ? err.data
          : "Could not remove your check-in. Try again.",
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <form
      id="check-in-form"
      onSubmit={(event) => void submit(event)}
      className="space-y-4 rounded-xl border border-border bg-muted/20 p-4"
      aria-label="Your team check-in"
    >
      <p id="check-in-sharing" className="text-sm text-muted-foreground">
        Shared with active members of <strong className="text-foreground">{teamName}</strong>. One
        current update per person; saving replaces your previous update. Leave optional answers
        blank when they do not apply.
      </p>
      <div className="grid gap-4 lg:grid-cols-3">
        {QUESTIONS.map((question) => (
          <div key={question.key} className="min-w-0 space-y-2">
            <div className="flex items-baseline justify-between gap-2">
              <label htmlFor={`check-in-${question.key}`} className="text-sm font-medium">
                {question.label}
              </label>
              <span className="stat-num text-xs text-muted-foreground" aria-hidden>
                {answers[question.key].length}/{CHECK_IN_MAX_LENGTH}
              </span>
            </div>
            <Textarea
              id={`check-in-${question.key}`}
              autoFocus={question.key === "workingOn"}
              value={answers[question.key]}
              maxLength={CHECK_IN_MAX_LENGTH}
              disabled={busy}
              rows={3}
              placeholder={question.placeholder}
              aria-describedby="check-in-sharing check-in-limit"
              onChange={(event) =>
                setAnswers((previous) => ({ ...previous, [question.key]: event.target.value }))
              }
            />
          </div>
        ))}
      </div>
      <p id="check-in-limit" className="text-sm text-muted-foreground">
        At least one answer; up to 280 characters each. Check-ins are self-reported, not performance
        ratings.
      </p>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          type="submit"
          className="min-h-11"
          disabled={busy || !Object.values(answers).some((answer) => answer.trim())}
        >
          {busy && <Loader2 className="size-4 animate-spin" />}Share check-in
        </Button>
        <Button
          type="button"
          variant="outline"
          className="min-h-11"
          disabled={busy}
          onClick={onClose}
        >
          Cancel
        </Button>
        {existing && (
          <Button
            type="button"
            variant="ghost"
            className="min-h-11 text-destructive"
            disabled={busy}
            onClick={() => void removeMine()}
          >
            Remove my check-in
          </Button>
        )}
      </div>
    </form>
  );
}
