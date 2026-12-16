import { Component, useEffect, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "convex/react";
import {
  ArrowRight,
  GitCommitHorizontal,
  GitPullRequest,
  MessageSquare,
  Settings2,
} from "lucide-react";
import type { Id } from "@convex/_generated/dataModel";
import { api } from "@convex/_generated/api";
import { daysAgoStr } from "@/lib/dates";
import { scrollHomeSection } from "@/lib/scroll-home-section";
import { useGithubTeamMemberships } from "@/hooks/use-github-team-memberships";
import {
  canCompareWeeks,
  formatWeekDate,
  HOME_METRICS,
  weeklyChange,
  weeklyTotal,
} from "@/lib/weekly-brief";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { HomeActivityChart } from "./home-activity-chart";
import { WeeklyTeamBrief } from "./weekly-team-brief";
import { TeamUpdates } from "./team-updates";

type HomeTeam = {
  teamId: Id<"teams">;
  name: string;
  role: "pm" | "member";
  githubRepoFullName: string | null;
};

function HomeSkeleton() {
  return (
    <div className="space-y-5" role="status" aria-label="Loading weekly activity">
      <span className="sr-only">Loading weekly activity…</span>
      <div className="grid gap-4 md:grid-cols-3">
        {[0, 1, 2].map((index) => (
          <Skeleton key={index} className="h-40 rounded-2xl" />
        ))}
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        <Skeleton className="h-96 rounded-2xl" />
        <Skeleton className="h-96 rounded-2xl" />
      </div>
    </div>
  );
}

// A lost membership or unavailable query should not take the navigation down.
class HomeQueryBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="rounded-2xl border border-border bg-card p-6">
        <h2 className="text-lg font-semibold">The weekly brief is unavailable</h2>
        <p className="mt-2 text-muted-foreground">
          Try your personal view or reload. Team access may have changed; your other features are
          still available.
        </p>
        <Button
          variant="outline"
          className="mt-4 min-h-11"
          onClick={() => this.setState({ failed: false })}
        >
          Try again
        </Button>
      </div>
    );
  }
}

function HomeActivity({ team }: { team?: HomeTeam }) {
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const activity = useQuery(api.home.getWeeklyActivity, {
    endDate: daysAgoStr(0),
    ...(team?.role === "pm" ? { teamId: team.teamId } : {}),
  });
  const checkIns = useQuery(api.checkIns.getTeamUpdates, team ? { teamId: team.teamId } : "skip");
  if (activity === undefined) return <HomeSkeleton />;
  const demoRecords = activity.current.seededRecords + activity.previous.seededRecords;
  const icons = [GitCommitHorizontal, GitPullRequest, MessageSquare];
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
        <span className="font-medium text-foreground">{activity.name}</span>
        <span>
          {formatWeekDate(activity.startDate)} – {formatWeekDate(activity.endDate)} · Last 7 days
          (UTC)
        </span>
        {demoRecords > 0 && (
          <span className="rounded-md bg-accent px-3 py-1 font-medium text-accent-foreground">
            Demo data included
          </span>
        )}
      </div>
      {activity.scope === "team" && (
        <p className="text-sm text-muted-foreground">
          {activity.memberCount} member accounts · All repositories · Available records only
        </p>
      )}
      <div className="grid gap-4 md:grid-cols-3">
        {HOME_METRICS.map((metric, index) => {
          const value = weeklyTotal(activity.current, metric.key);
          const Icon = icons[index] ?? GitCommitHorizontal;
          return (
            <section
              key={metric.key}
              className="min-w-0 rounded-2xl border border-border/60 bg-card p-5"
              aria-label={metric.label}
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-medium">{metric.label}</h2>
                <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              </div>
              <p className="stat-num my-3 text-4xl font-semibold">
                {value?.toLocaleString() ?? "—"}
              </p>
              <p className="text-sm text-muted-foreground">{metric.explanation}</p>
              <p className="mt-2 text-sm text-muted-foreground">
                {canCompareWeeks(activity)
                  ? weeklyChange(activity, metric.key)
                  : value === null
                    ? "Not synced yet"
                    : "Recorded total · last 7 days"}
              </p>
            </section>
          );
        })}
      </div>
      <div className="grid min-w-0 gap-5 xl:grid-cols-2">
        <WeeklyTeamBrief
          activity={activity}
          onShowSource={() => {
            setSourcesOpen(true);
            requestAnimationFrame(() => scrollHomeSection("weekly-source"));
          }}
          checkIns={checkIns}
          hasTeam={Boolean(team)}
          now={now}
        />
        <HomeActivityChart activity={activity} />
      </div>
      {team && <TeamUpdates key={team.teamId} teamId={team.teamId} updates={checkIns} now={now} />}
      <details
        id="weekly-source"
        className="scroll-mt-4 rounded-2xl border border-border/60 bg-card p-5"
        open={sourcesOpen}
        onToggle={(event) => setSourcesOpen(event.currentTarget.open)}
      >
        <summary className="min-h-11 cursor-pointer py-2 text-base font-semibold focus-visible:outline-2 focus-visible:outline-ring">
          Supporting numbers & data coverage
        </summary>
        <div className="mt-3 space-y-4 text-sm text-muted-foreground">
          <p>
            {activity.current.membersWithData} of {activity.memberCount} accounts have records this
            week. {activity.current.observedRecords} of {activity.memberCount * 7} possible{" "}
            {activity.scope === "team" ? "member-days" : "days"} are recorded. Totals sum available
            GitHub records. Missing records are not zero. Comparisons appear only when both weeks
            have complete, non-demo coverage.
          </p>
          {demoRecords > 0 && (
            <p>
              {activity.current.seededRecords} generated member-day records this week;{" "}
              {activity.previous.seededRecords} in the previous week.
            </p>
          )}
          {activity.current.migratedRecords > 0 && (
            <p>
              {activity.current.migratedRecords} older self-reported records excluded from this
              week.
            </p>
          )}
          <p>
            Latest stored GitHub fetch:{" "}
            {activity.latestFetchedAt
              ? `${new Date(activity.latestFetchedAt).toISOString().replace("T", " ").slice(0, 16)} UTC`
              : "Not synced yet"}
            . This is not a guarantee that every member is up to date.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[440px] text-left text-sm">
              <caption className="sr-only">Daily source values for the weekly brief</caption>
              <thead>
                <tr className="border-b border-border text-foreground">
                  <th scope="col" className="py-3 pr-4">
                    Date (UTC)
                  </th>
                  <th scope="col" className="py-3 pr-4">
                    Commits
                  </th>
                  <th scope="col" className="py-3 pr-4">
                    PRs opened
                  </th>
                  <th scope="col" className="py-3 pr-4">
                    Reviews
                  </th>
                  <th scope="col" className="py-3">
                    Accounts
                  </th>
                </tr>
              </thead>
              <tbody>
                {activity.current.days.map((day) => (
                  <tr key={day.date} className="border-b border-border/50 last:border-0">
                    <th scope="row" className="py-3 pr-4 font-normal">
                      {formatWeekDate(day.date)}
                    </th>
                    <td className="stat-num py-3 pr-4">{day.commits ?? "—"}</td>
                    <td className="stat-num py-3 pr-4">{day.pullRequestsOpened ?? "—"}</td>
                    <td className="stat-num py-3 pr-4">{day.reviews ?? "—"}</td>
                    <td className="stat-num py-3">
                      {day.observedMembers}/{activity.memberCount}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>
            PRs opened are requests created during this window, not currently open or merged PRs.
            Private logs and personal health signals are excluded from this brief.
          </p>
          {activity.scope === "team" && (
            <p>
              {activity.repoFullName ? `Linked project: ${activity.repoFullName}. ` : ""}
              Team totals sum account activity across all repositories, not just the linked project.
              A shared commit may appear in more than one account, so these are not unique
              repository commit counts.
            </p>
          )}
        </div>
      </details>
    </div>
  );
}

export function HomeView() {
  const membershipError = useGithubTeamMemberships();
  const teams: HomeTeam[] | undefined = useQuery(api.teams.getMyTeams, {});
  const [selection, setSelection] = useState<string | null>(null);
  const managedTeams = teams?.filter((team) => team.role === "pm") ?? [];
  const selectedTeam =
    selection === "personal"
      ? undefined
      : (teams?.find((team) => team.teamId === selection) ?? managedTeams[0] ?? teams?.[0]);
  return (
    <div className="space-y-6">
      {membershipError && (
        <p role="status" className="text-sm text-muted-foreground">
          {membershipError}
        </p>
      )}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Your week, at a glance
          </h2>
          <p className="mt-2 text-base text-muted-foreground">
            See what happened, check what’s missing, and choose a next step.
          </p>
        </div>
        <div className="space-y-2">
          <label htmlFor="home-scope" className="block text-sm font-medium">
            Workspace
          </label>
          <select
            id="home-scope"
            className="min-h-11 w-full max-w-xs rounded-lg border border-input bg-background px-3 text-base"
            disabled={teams === undefined}
            value={selectedTeam?.teamId ?? "personal"}
            onChange={(event) => setSelection(event.target.value)}
          >
            <option value="personal">Your activity</option>
            {teams?.map((team) => (
              <option key={team.teamId} value={team.teamId}>
                {team.name} · {team.role === "pm" ? "Team" : "Check-ins"}
              </option>
            ))}
          </select>
        </div>
      </div>
      {teams === undefined ? (
        <HomeSkeleton />
      ) : (
        <>
          {!selectedTeam && (
            <p className="text-sm text-muted-foreground">
              Showing your own GitHub activity. Choose a team workspace above to see and share
              check-ins.
              {teams.length === 0 && (
                <>
                  {" "}
                  <Link
                    to="/team"
                    className="font-medium text-primary underline underline-offset-4"
                  >
                    Set up a team
                  </Link>{" "}
                  to get started.
                </>
              )}
            </p>
          )}
          {selectedTeam?.role === "member" && (
            <p className="text-sm text-muted-foreground">
              Your GitHub activity, with shared check-ins for {selectedTeam.name}. Team-wide
              activity totals remain manager-only.
            </p>
          )}
          <HomeQueryBoundary key={selectedTeam?.teamId ?? "personal"}>
            <HomeActivity {...(selectedTeam ? { team: selectedTeam } : {})} />
          </HomeQueryBoundary>
        </>
      )}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-muted/40 p-5">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <Settings2 className="size-4" aria-hidden />
            Need more detail?
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            All existing charts, personal habits, AI summaries and city tools are in Advanced
            analysis.
          </p>
        </div>
        <Button asChild variant="outline" className="min-h-11">
          <Link to="/dashboard" search={{ view: "analytics" }}>
            Advanced analysis <ArrowRight />
          </Link>
        </Button>
      </section>
    </div>
  );
}
