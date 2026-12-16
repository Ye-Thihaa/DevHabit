import { useRef, useState } from "react";
import { Users } from "lucide-react";
import type { Id } from "@convex/_generated/dataModel";
import { isCheckInOutdated, type TeamUpdates as Updates } from "@/lib/team-check-ins";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Card } from "./card";
import { CheckInForm } from "./check-in-form";

export function TeamUpdates({
  teamId,
  updates,
  now,
}: {
  teamId: Id<"teams">;
  updates: Updates | undefined;
  now: number;
}) {
  const [editing, setEditing] = useState(false);
  const [message, setMessage] = useState("");
  const trigger = useRef<HTMLButtonElement>(null);
  const mine = updates?.entries.find((entry) => entry.isOwn);
  const close = () => {
    setEditing(false);
    requestAnimationFrame(() => trigger.current?.focus());
  };
  return (
    <section
      id="team-updates"
      tabIndex={-1}
      className="scroll-mt-4"
      aria-label="Shared team updates"
    >
      <Card
        title="Team updates"
        description={
          updates
            ? `${updates.teamName} · Shared check-ins, newest first. Updates older than 7 days are outdated.`
            : "Loading shared check-ins…"
        }
        icon={Users}
      >
        {updates === undefined ? (
          <Skeleton className="h-24 w-full" aria-label="Loading team check-ins" />
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground">
                {updates.entries.length} of {updates.memberCount} teammates have shared an update.
              </p>
              <Button
                ref={trigger}
                type="button"
                variant="outline"
                className="min-h-11"
                aria-expanded={editing}
                aria-controls="check-in-form"
                onClick={() => {
                  setEditing((open) => !open);
                  setMessage("");
                }}
              >
                {mine ? "Update my check-in" : "Add my check-in"}
              </Button>
            </div>
            <p role="status" className="text-sm text-muted-foreground">
              {message}
            </p>
            {editing && (
              <CheckInForm
                teamId={teamId}
                teamName={updates.teamName}
                existing={mine}
                onClose={close}
                onSaved={(result) => {
                  setMessage(result);
                  close();
                }}
              />
            )}
            {updates.entries.length === 0 ? (
              <p className="rounded-xl bg-muted/30 p-4 text-muted-foreground">
                No shared check-ins yet. Add a short update to let teammates know what you are
                working on or where you need help.
              </p>
            ) : (
              <ul className="space-y-3">
                {updates.entries.map((entry) => {
                  const outdated = isCheckInOutdated(entry, now);
                  return (
                    <li key={entry.userId} className="rounded-xl border border-border/60 p-4">
                      <div className="flex flex-wrap items-center gap-3">
                        <Avatar className="size-9">
                          <AvatarImage src={entry.image ?? undefined} alt="" />
                          <AvatarFallback aria-hidden>
                            {entry.name
                              .trim()
                              .split(/\s+/)
                              .slice(0, 2)
                              .map((part) => part[0])
                              .join("")
                              .toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0 flex-1">
                          <p className="break-words text-base font-medium">
                            {entry.name}
                            {entry.isOwn ? " (you)" : ""}
                          </p>
                          <time
                            dateTime={new Date(entry.updatedAt).toISOString()}
                            className="text-sm text-muted-foreground"
                          >
                            {new Date(entry.updatedAt).toISOString().replace("T", " ").slice(0, 16)}{" "}
                            UTC
                          </time>
                        </div>
                        {outdated && (
                          <span className="rounded-md bg-muted px-2 py-1 text-sm text-muted-foreground">
                            Outdated
                          </span>
                        )}
                      </div>
                      <dl className="mt-4 grid min-w-0 gap-4 lg:grid-cols-3">
                        {[
                          ["Working on", entry.workingOn],
                          ["Blocked by", entry.blockedBy],
                          ["Need help with", entry.needHelp],
                        ]
                          .filter(([, value]) => value?.trim())
                          .map(([label, value]) => (
                            <div key={label} className="min-w-0">
                              <dt className="text-sm font-medium">{label}</dt>
                              <dd className="mt-1 whitespace-pre-wrap break-words text-base text-muted-foreground [overflow-wrap:anywhere]">
                                {value}
                              </dd>
                            </div>
                          ))}
                      </dl>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </Card>
    </section>
  );
}
