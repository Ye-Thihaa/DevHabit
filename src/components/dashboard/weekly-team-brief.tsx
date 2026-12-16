import { ArrowRight, ClipboardList } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Card } from "./card";
import { Button } from "@/components/ui/button";
import { buildWeeklyBrief, type WeeklyActivity } from "@/lib/weekly-brief";
import { summarizeCheckIns, type TeamUpdates } from "@/lib/team-check-ins";
import { scrollHomeSection } from "@/lib/scroll-home-section";

export function WeeklyTeamBrief({
  activity,
  onShowSource,
  checkIns,
  hasTeam,
  now,
}: {
  activity: WeeklyActivity;
  onShowSource: () => void;
  checkIns: TeamUpdates | undefined;
  hasTeam: boolean;
  now: number;
}) {
  const brief = buildWeeklyBrief(activity);
  const shared = checkIns ? summarizeCheckIns(checkIns, now) : null;
  return (
    <Card
      title={activity.scope === "team" ? "Weekly team brief" : "Your weekly brief"}
      description="A short read on the last 7 days. Synced activity and shared updates stay clearly labelled."
      icon={ClipboardList}
    >
      <dl className="space-y-5 text-base leading-relaxed">
        {[
          ["What happened", brief.happened],
          ["What needs attention", brief.attention],
          ...(hasTeam
            ? [["From shared check-ins", shared?.text ?? "Loading shared team updates…"]]
            : []),
          ["Next step", shared?.next ?? brief.next],
        ].map(([heading, body]) => (
          <div key={heading}>
            <dt className="font-semibold">{heading}</dt>
            <dd className="mt-1 text-muted-foreground">{body}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-5 flex flex-wrap gap-2">
        {hasTeam && (
          <Button asChild className="min-h-11">
            <a
              href="#team-updates"
              onClick={(event) => {
                event.preventDefault();
                scrollHomeSection("team-updates");
              }}
            >
              View team updates <ArrowRight />
            </a>
          </Button>
        )}
        {brief.action === "sync" && (
          <Button asChild className="min-h-11">
            <Link to="/dashboard" search={{ view: "sync" }}>
              {activity.scope === "team" ? "Sync your activity" : "Sync GitHub"}
              <ArrowRight />
            </Link>
          </Button>
        )}
        <Button asChild variant="outline" className="min-h-11">
          <a
            href="#weekly-source"
            onClick={(event) => {
              event.preventDefault();
              onShowSource();
            }}
          >
            View supporting numbers <ArrowRight />
          </a>
        </Button>
      </div>
    </Card>
  );
}
