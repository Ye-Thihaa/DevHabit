import { useQuery } from "convex/react";
import { Link } from "@tanstack/react-router";
import { AlertCircle, CheckCircle2, CircleHelp, Loader2 } from "lucide-react";
import { api } from "@convex/_generated/api";
import {
  connectionPresentation,
  connectionTimestamp,
  CONNECTION_NAMES,
  receivedActivity,
  type ConnectionProvider,
} from "@/lib/connection-health";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { scrollHomeSection } from "@/lib/scroll-home-section";

export function ConnectionHealthStatus({
  provider,
  busy = false,
  settingsPage = false,
  compact = false,
  showSyncLink = true,
}: {
  provider: ConnectionProvider;
  busy?: boolean;
  settingsPage?: boolean;
  compact?: boolean;
  showSyncLink?: boolean;
}) {
  const health = useQuery(api.connections.getHealth, { provider });
  if (health === undefined)
    return (
      <Skeleton
        className="my-4 h-28 w-full"
        aria-label={`Loading ${CONNECTION_NAMES[provider]} connection health`}
      />
    );
  const view = connectionPresentation(health);
  const Icon = busy
    ? Loader2
    : view.tone === "error"
      ? AlertCircle
      : view.tone === "success"
        ? CheckCircle2
        : CircleHelp;
  return (
    <div
      className="space-y-3 rounded-xl bg-muted/30 p-4"
      aria-label={`${CONNECTION_NAMES[provider]} connection health`}
    >
      <p
        role="status"
        className={cn(
          "flex items-center gap-2 text-sm font-semibold",
          busy
            ? "text-foreground"
            : view.tone === "error"
              ? "text-destructive"
              : view.tone === "success" && !busy
                ? "text-success"
                : "text-foreground",
        )}
      >
        <Icon
          aria-hidden
          className={cn("size-4 shrink-0", busy && "animate-spin motion-reduce:animate-none")}
        />
        {busy ? "Syncing…" : view.label}
      </p>
      <p className="text-sm text-muted-foreground">{view.description}</p>
      {compact && (
        <p className="text-sm text-muted-foreground">
          Last successful sync: {connectionTimestamp(health.lastSuccessAt)}
        </p>
      )}
      <details open={!compact} className="text-sm">
        <summary hidden={!compact} className="min-h-11 cursor-pointer py-3 font-medium">
          Sync details
        </summary>
        <dl className={cn("grid gap-3 text-sm", !compact && "sm:grid-cols-3")}>
          <div>
            <dt className="text-muted-foreground">Last successful sync</dt>
            <dd className="mt-1 break-words">{connectionTimestamp(health.lastSuccessAt)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Synced range</dt>
            <dd className="mt-1 break-words">
              {health.facts
                ? `${health.facts.startDate} → ${health.facts.endDate}`
                : "Not checked yet"}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Activity received</dt>
            <dd className="mt-1">{receivedActivity(health.facts)}</dd>
          </div>
        </dl>
      </details>
      {health.outcome === "error" && (
        <p className="text-sm text-muted-foreground">
          Latest attempt: {connectionTimestamp(health.checkedAt)}. Any values above are from the
          last successful sync.
        </p>
      )}
      <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
        {view.action === "settings" && settingsPage && provider !== "github" ? (
          <a
            href={`#${provider}-settings`}
            onClick={(event) => {
              event.preventDefault();
              scrollHomeSection(`${provider}-settings`);
            }}
            className="inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-4"
          >
            Edit saved details
          </a>
        ) : view.action === "settings" && !settingsPage ? (
          <Link
            to="/settings"
            className="inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-4"
          >
            Review connection settings
          </Link>
        ) : showSyncLink ? (
          <Link
            to="/dashboard"
            search={{ view: "sync" }}
            className="inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-4"
          >
            {health.outcome === "error" ? "Retry from Sync" : "Open sync controls"}
          </Link>
        ) : null}
        {provider === "wakatime" && (
          <details className="w-full text-muted-foreground">
            <summary className="min-h-11 cursor-pointer py-3 font-medium text-foreground">
              Check tracking setup
            </summary>
            <ol className="ml-5 list-decimal space-y-2">
              <li>Install WakaTime in the editor or Codex CLI you use.</li>
              <li>
                Use your WakaTime API key in that plugin. Keep your personal OAuth token in
                DevHabit.
              </li>
              <li>Check that activity appears on your WakaTime dashboard, then sync here again.</li>
            </ol>
            <p className="mt-3">
              DevHabit reads reported activity; it cannot check your local plugin or recover
              unrecorded time.
            </p>
            <a
              href="https://wakatime.com/plugins"
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-4"
            >
              WakaTime plugin setup
            </a>
          </details>
        )}
      </div>
    </div>
  );
}
