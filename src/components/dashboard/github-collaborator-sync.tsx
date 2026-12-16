import { useEffect, useState } from "react";
import { useAction, useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { Github, Loader2, RefreshCw } from "lucide-react";
import type { Id } from "@convex/_generated/dataModel";
import { api } from "@convex/_generated/api";
import { Card } from "./card";
import { Button } from "@/components/ui/button";

export function GithubCollaboratorSync({
  teamId,
  repo,
}: {
  teamId: Id<"teams">;
  repo: string | null;
}) {
  const state = useQuery(api.githubCollaborators.getStatus, { teamId });
  const setAuto = useMutation(api.githubCollaborators.setAutoSync);
  const sync = useAction(api.githubCollaborators.sync);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  // Existing linked teams opt into the requested automatic import when opened.
  useEffect(() => {
    if (repo && state?.enabled === null) {
      void setAuto({ teamId, enabled: true }).catch(() =>
        setError("Could not enable automatic sync. Try the switch again."),
      );
    }
  }, [repo, state?.enabled, setAuto, teamId]);
  const toggle = async (enabled: boolean) => {
    setBusy(true);
    setError(null);
    setMessage("");
    try {
      await setAuto({ teamId, enabled });
    } catch (err) {
      setError(
        err instanceof ConvexError && typeof err.data === "string"
          ? err.data
          : "Could not change automatic sync.",
      );
    } finally {
      setBusy(false);
    }
  };
  const refresh = async () => {
    setBusy(true);
    setError(null);
    setMessage("");
    try {
      const result = await sync({ teamId });
      setMessage(
        result.applied
          ? `Roster refreshed: ${result.added} added, ${result.linked} linked to accounts, ${result.waiting} waiting for sign-in, ${result.removed} removed from the GitHub-managed roster.`
          : "A newer sync or repository change took priority. The roster will update automatically.",
      );
    } catch (err) {
      setError(
        err instanceof ConvexError && typeof err.data === "string"
          ? err.data
          : "Could not sync collaborators. Your existing roster is unchanged.",
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card
      title="GitHub collaborators"
      description="Automatically bring repository collaborators into this team. Manual invitations stay available."
      icon={Github}
    >
      {!repo ? (
        <p className="text-muted-foreground">
          Link a repository below to start automatic collaborator sync.
        </p>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex min-h-11 cursor-pointer items-center gap-3 text-base">
              <input
                type="checkbox"
                checked={state?.enabled === true}
                disabled={busy || state === undefined}
                onChange={(event) => void toggle(event.target.checked)}
                className="size-5 accent-primary"
              />
              Auto-sync collaborators
            </label>
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              disabled={busy || !state?.enabled}
              onClick={() => void refresh()}
            >
              {busy ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <RefreshCw className="size-4" />
              )}
              Sync now
            </Button>
          </div>
          <p className="text-sm text-muted-foreground">
            {state === undefined
              ? "Loading sync settings…"
              : state.enabled
                ? "Automatic refresh every 15 minutes, including while this page is closed."
                : "Automatic sync is paused. Existing memberships stay in place."}
          </p>
          <p className="text-sm text-muted-foreground">
            New collaborators appear as “Waiting for sign-in” until they use their GitHub account in
            DevHabit.
          </p>
          <p className="text-sm text-muted-foreground">
            Last successful sync:{" "}
            {state?.lastSyncedAt
              ? `${new Date(state.lastSyncedAt).toISOString().replace("T", " ").slice(0, 16)} UTC`
              : "Not yet synced"}
          </p>
          {(error || state?.error) && (
            <p role="alert" className="text-sm text-destructive">
              {error ?? state?.error}
            </p>
          )}
          <details className="text-sm text-muted-foreground">
            <summary className="min-h-11 cursor-pointer py-3 font-medium text-foreground">
              How members are linked
            </summary>
            <div className="space-y-3 pt-2">
              <p>Verified GitHub accounts link automatically. No invitation emails are sent.</p>
              <p>
                Only GitHub-imported memberships are removed when repository access disappears.
                Manual members and the project manager are preserved.
              </p>
              <p>
                Activity and WakaTime connections still belong to each member. Importing
                collaborators does not sync their coding time.
              </p>
            </div>
          </details>
          <p role="status" className="text-sm text-muted-foreground">
            {message}
          </p>
        </div>
      )}
    </Card>
  );
}
