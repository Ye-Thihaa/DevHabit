import { useTimezoneSync } from "@/hooks/use-timezone-sync";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useConvexAuth } from "@convex-dev/auth/react";
import { useAction, useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import {
  AlertCircle,
  CheckCircle2,
  Github,
  Loader2,
  Plus,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { useEffect, useState } from "react";

import { AppShell } from "@/components/app-shell";
import { Card } from "@/components/dashboard/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { GithubCollaboratorSync } from "@/components/dashboard/github-collaborator-sync";
import { useGithubTeamMemberships } from "@/hooks/use-github-team-memberships";
import { TeamPeopleUpdates } from "@/components/dashboard/team-people-updates";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

type TeamTab = "people" | "activity" | "manage";

export const Route = createFileRoute("/team")({
  validateSearch: (search: Record<string, unknown>): { tab?: TeamTab } =>
    search.tab === "people" || search.tab === "activity" || search.tab === "manage"
      ? { tab: search.tab }
      : {},
  head: () => ({
    meta: [
      { title: "Team — devhabit" },
      {
        name: "description",
        content: "Project-manager view: roster, GitHub repo, and a measured-only member overview.",
      },
    ],
  }),
  component: TeamPage,
});

const BURNOUT_BADGE: Record<string, string> = {
  low: "border-transparent bg-success/15 text-success",
  moderate: "border-transparent bg-chart-5/20 text-chart-5",
  high: "border-transparent bg-destructive/15 text-destructive",
};

function StatusMessage({
  status,
}: {
  status: { kind: "success" | "error"; message: string } | null;
}) {
  if (!status) return null;
  return (
    <div
      role="status"
      className={cn(
        "mt-3 flex items-start gap-2 rounded-lg border p-3 text-sm",
        status.kind === "success"
          ? "border-success/40 bg-success/10 text-success"
          : "border-destructive/40 bg-destructive/10 text-destructive",
      )}
    >
      {status.kind === "success" ? (
        <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
      ) : (
        <AlertCircle className="mt-0.5 size-4 shrink-0" />
      )}
      <span>{status.message}</span>
    </div>
  );
}

function CreateTeamCard({ onCreated }: { onCreated: (teamId: string) => void }) {
  const createTeam = useMutation(api.teams.createTeam);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ kind: "success" | "error"; message: string } | null>(null);

  const handleCreate = async () => {
    if (!name.trim()) return;
    setBusy(true);
    setStatus(null);
    try {
      const { teamId } = await createTeam({ name: name.trim() });
      setName("");
      onCreated(teamId);
    } catch (err) {
      setStatus({
        kind: "error",
        message: err instanceof ConvexError ? (err.data as string) : "Failed to create team.",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card
      title="Create a team"
      description="You become the project manager. Individual dashboards for every member stay exactly as they are — this only adds a shared, measured-only overview on top."
      icon={Users}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1 space-y-2">
          <Label htmlFor="team-name">Team name</Label>
          <Input
            id="team-name"
            placeholder="Rocket squad"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <Button disabled={busy} onClick={() => void handleCreate()}>
          {busy && <Loader2 className="size-4 animate-spin" />}
          Create team
        </Button>
      </div>
      <StatusMessage status={status} />
    </Card>
  );
}

function InviteMemberCard({ teamId }: { teamId: string }) {
  const inviteMember = useMutation(api.teams.inviteMember);
  const sendInviteEmail = useAction(api.teams.sendInviteEmail);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ kind: "success" | "error"; message: string } | null>(null);
  const [joinLink, setJoinLink] = useState<string | null>(null);

  const handleInvite = async () => {
    if (!email.trim()) return;
    setBusy(true);
    setStatus(null);
    setJoinLink(null);
    try {
      const { inviteToken } = await inviteMember({ teamId: teamId as never, email: email.trim() });
      const result = await sendInviteEmail({ teamId: teamId as never, inviteToken });
      setEmail("");
      if (result.sent) {
        setStatus({ kind: "success", message: `Invite emailed to ${email.trim()}.` });
      } else {
        // No RESEND_API_KEY configured on this deployment — hand the PM the
        // link directly rather than pretending an email went out.
        setJoinLink(new URL(result.joinUrl, window.location.origin).href);
        setStatus({
          kind: "success",
          message: "Invite created. Email wasn't sent. Share this link directly.",
        });
      }
    } catch (err) {
      setStatus({
        kind: "error",
        message: err instanceof ConvexError ? (err.data as string) : "Failed to send invite.",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card
      title="Invite a team member"
      description="They'll sign in with GitHub (same as you did) and show up in the roster once they accept."
      icon={UserPlus}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1 space-y-2">
          <Label htmlFor="invite-email">Email</Label>
          <Input
            id="invite-email"
            type="email"
            placeholder="teammate@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <Button disabled={busy} onClick={() => void handleInvite()}>
          {busy && <Loader2 className="size-4 animate-spin" />}
          Send invite
        </Button>
      </div>
      <StatusMessage status={status} />
      {joinLink && (
        <p className="mt-2 break-all rounded-lg border border-border bg-muted/50 p-2 font-mono text-xs">
          {joinLink}
        </p>
      )}
    </Card>
  );
}

function TeamGithubRepoCard({
  teamId,
  currentRepo,
}: {
  teamId: string;
  currentRepo: string | null;
}) {
  const linkGithubRepo = useAction(api.teams.linkGithubRepo);
  const createGithubRepo = useAction(api.teams.createGithubRepo);
  const [mode, setMode] = useState<"link" | "create">("link");
  const [ownerRepo, setOwnerRepo] = useState("");
  const [newRepoName, setNewRepoName] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ kind: "success" | "error"; message: string } | null>(null);

  const handleLink = async () => {
    if (!ownerRepo.trim()) return;
    setBusy(true);
    setStatus(null);
    try {
      const result = await linkGithubRepo({ teamId: teamId as never, ownerRepo: ownerRepo.trim() });
      setOwnerRepo(result.fullName);
      setStatus({ kind: "success", message: `Linked ${result.fullName}.` });
    } catch (err) {
      setStatus({
        kind: "error",
        message: err instanceof ConvexError ? (err.data as string) : "Failed to link repo.",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleCreate = async () => {
    if (!newRepoName.trim()) return;
    setBusy(true);
    setStatus(null);
    try {
      const result = await createGithubRepo({ teamId: teamId as never, name: newRepoName.trim() });
      setNewRepoName("");
      setStatus({ kind: "success", message: `Created ${result.fullName}.` });
    } catch (err) {
      setStatus({
        kind: "error",
        message: err instanceof ConvexError ? (err.data as string) : "Failed to create repo.",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card
      title="GitHub repository"
      description="Link an existing repository. Only the connected GitHub account owner can create one here."
      icon={Github}
    >
      {currentRepo && (
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-border bg-muted/50 px-3 py-2 text-sm">
          <span className="text-muted-foreground">Linked —</span>
          <a
            href={`https://github.com/${currentRepo}`}
            target="_blank"
            rel="noreferrer"
            className="font-mono text-xs underline"
          >
            {currentRepo}
          </a>
        </div>
      )}

      <div className="mb-3 flex rounded-lg border border-border p-0.5 sm:w-fit">
        <button
          type="button"
          onClick={() => setMode("link")}
          className={cn(
            "rounded-md px-3 py-1 text-xs transition-colors",
            mode === "link" ? "bg-accent text-accent-foreground" : "text-muted-foreground",
          )}
        >
          Link existing
        </button>
        <button
          type="button"
          onClick={() => setMode("create")}
          className={cn(
            "rounded-md px-3 py-1 text-xs transition-colors",
            mode === "create" ? "bg-accent text-accent-foreground" : "text-muted-foreground",
          )}
        >
          Create new
        </button>
      </div>

      {mode === "link" ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1 space-y-2">
            <Label htmlFor="owner-repo">Repository name or GitHub URL</Label>
            <Input
              id="owner-repo"
              className="font-mono"
              placeholder="Ye-Thihaa/DevHabit or a GitHub URL"
              aria-describedby="owner-repo-hint"
              value={ownerRepo}
              onChange={(e) => setOwnerRepo(e.target.value)}
            />
            <p id="owner-repo-hint" className="text-sm text-muted-foreground">
              You can paste the full repository URL, including .git.
            </p>
          </div>
          <Button disabled={busy} onClick={() => void handleLink()}>
            {busy && <Loader2 className="size-4 animate-spin" />}
            Link
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1 space-y-2">
            <Label htmlFor="new-repo-name">New repo name</Label>
            <Input
              id="new-repo-name"
              className="font-mono"
              placeholder="widgets"
              value={newRepoName}
              onChange={(e) => setNewRepoName(e.target.value)}
            />
          </div>
          <Button disabled={busy} onClick={() => void handleCreate()}>
            {busy && <Loader2 className="size-4 animate-spin" />}
            <Plus className="size-4" />
            Create
          </Button>
        </div>
      )}
      <StatusMessage status={status} />
    </Card>
  );
}

function TeamRosterCard({ teamId }: { teamId: string }) {
  const roster = useQuery(api.teams.getTeamRoster, { teamId: teamId as never });

  return (
    <Card
      title="Roster"
      description="Members and GitHub collaborators, with their sign-in status."
      icon={Users}
    >
      {roster === undefined ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : roster.length === 0 ? (
        <p className="text-sm text-muted-foreground">No members yet.</p>
      ) : (
        <ul className="space-y-2">
          {roster.map(
            (m: {
              memberId: string;
              email: string;
              role: string;
              status: string;
              githubLogin: string | null;
              githubAvatarUrl: string | null;
              source: string;
            }) => (
              <li
                key={m.memberId}
                className="flex flex-col gap-3 rounded-lg border border-border px-3 py-3 text-sm sm:flex-row sm:items-center"
              >
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  {m.githubLogin && (
                    <Avatar className="size-8">
                      <AvatarImage src={m.githubAvatarUrl ?? undefined} alt="" />
                      <AvatarFallback>{m.githubLogin.slice(0, 2).toUpperCase()}</AvatarFallback>
                    </Avatar>
                  )}
                  <span className="min-w-0 flex-1 truncate">
                    {m.githubLogin ? (
                      <a
                        href={`https://github.com/${encodeURIComponent(m.githubLogin)}`}
                        target="_blank"
                        rel="noreferrer"
                        className="font-medium text-primary underline-offset-4 hover:underline"
                      >
                        {m.githubLogin}
                      </a>
                    ) : (
                      m.email
                    )}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {m.source === "github" && <Badge variant="secondary">GitHub</Badge>}
                  <Badge variant={m.role === "pm" ? "default" : "secondary"}>
                    {m.role === "pm" ? "Manager" : "Member"}
                  </Badge>
                  <Badge variant={m.status === "active" ? "outline" : "secondary"}>
                    {m.status === "pending" && m.source === "github"
                      ? "Waiting for sign-in"
                      : m.status === "pending"
                        ? "Invited"
                        : "Active"}
                  </Badge>
                </div>
              </li>
            ),
          )}
        </ul>
      )}
    </Card>
  );
}

function MemberOverviewCard({ teamId }: { teamId: string }) {
  const refreshDay = useTimezoneSync();
  const [cursors, setCursors] = useState<string[]>([]);
  const overview = useQuery(api.teams.getTeamOverview, {
    teamId: teamId as never,
    cursor: cursors.at(-1),
    refreshDay,
  });
  const nextCursor = overview?.nextCursor;

  return (
    <Card
      title="Member overview"
      description={
        overview
          ? `Last ${overview.windowDays} days — measured activity and burnout risk level only. Private daily-log fields and the raw burnout score never appear here.`
          : "Measured activity and burnout risk level only."
      }
      icon={Users}
    >
      {overview === undefined ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : overview.members.length === 0 ? (
        <p className="text-sm text-muted-foreground">No active members yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-muted-foreground">
                <th className="pb-2 pr-4">Member</th>
                <th className="pb-2 pr-4">Commits (all repos)</th>
                <th className="pb-2 pr-4">
                  Coding hours{" "}
                  {overview.repoShortName ? `(${overview.repoShortName})` : "(all projects)"}
                </th>
                <th className="pb-2 pr-4">Reviews</th>
                <th className="pb-2 pr-4">Days active</th>
                <th className="pb-2">Burnout risk</th>
              </tr>
            </thead>
            <tbody>
              {overview.members.map(
                (m: {
                  email: string;
                  githubLogin: string | null;
                  commits: number;
                  codingHours: number;
                  hasMeasuredTime: boolean;
                  codingHoursScope: "repo" | "all";
                  reviews: number;
                  daysActive: number;
                  burnoutLevel: string | null;
                }) => (
                  <tr key={m.githubLogin ?? m.email} className="border-t border-border">
                    <td className="py-2 pr-4">{m.githubLogin ?? m.email}</td>
                    <td className="py-2 pr-4 font-mono">{m.commits}</td>
                    <td className="py-2 pr-4 font-mono">
                      {m.hasMeasuredTime ? (
                        `${m.codingHours.toFixed(1)}h`
                      ) : (
                        <span aria-label="No measured time">—</span>
                      )}
                    </td>
                    <td className="py-2 pr-4 font-mono">{m.reviews}</td>
                    <td className="py-2 pr-4 font-mono">
                      {m.daysActive}/{overview.windowDays}
                    </td>
                    <td className="py-2">
                      {m.burnoutLevel ? (
                        <Badge className={BURNOUT_BADGE[m.burnoutLevel]}>{m.burnoutLevel}</Badge>
                      ) : (
                        <span className="text-xs text-muted-foreground">insufficient data</span>
                      )}
                    </td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
          {overview.repoShortName && (
            <p className="mt-3 text-xs text-muted-foreground">
              Coding hours are scoped to the &ldquo;{overview.repoShortName}&rdquo; WakaTime
              project. Commits stay a total across all of each member's repos — GitHub sync doesn't
              record which repo a commit belongs to on a given day, only the day's total, so that
              figure can't be scoped the same way yet.
            </p>
          )}
        </div>
      )}
      {overview && (cursors.length > 0 || nextCursor) && (
        <nav aria-label="Member overview pages" className="mt-3 flex items-center gap-3">
          <Button
            variant="outline"
            disabled={!cursors.length}
            onClick={() => setCursors(cursors.slice(0, -1))}
          >
            Previous
          </Button>
          <span aria-live="polite">Page {cursors.length + 1}</span>
          <Button
            variant="outline"
            disabled={!nextCursor}
            onClick={() => nextCursor && setCursors([...cursors, nextCursor])}
          >
            Next
          </Button>
        </nav>
      )}
    </Card>
  );
}

function DeleteTeamCard({ teamId, onDeleted }: { teamId: string; onDeleted: () => void }) {
  const deleteTeam = useMutation(api.teams.deleteTeam);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ kind: "success" | "error"; message: string } | null>(null);

  const handleDelete = async () => {
    setBusy(true);
    setStatus(null);
    try {
      await deleteTeam({ teamId: teamId as never });
      onDeleted();
    } catch (err) {
      setStatus({
        kind: "error",
        message: err instanceof ConvexError ? (err.data as string) : "Failed to delete team.",
      });
      setConfirming(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card
      title="Danger zone"
      description="Deletes the team and every membership/invite row. Members' own dailyLogs/GitHub/WakaTime data is never touched — only this overlay."
      icon={Trash2}
    >
      {!confirming ? (
        <Button
          variant="outline"
          className="text-destructive hover:text-destructive"
          onClick={() => setConfirming(true)}
        >
          <Trash2 className="size-4" />
          Delete team
        </Button>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-muted-foreground">
            This can't be undone. Delete this team?
          </span>
          <Button variant="destructive" disabled={busy} onClick={() => void handleDelete()}>
            {busy && <Loader2 className="size-4 animate-spin" />}
            Yes, delete it
          </Button>
          <Button variant="outline" disabled={busy} onClick={() => setConfirming(false)}>
            Cancel
          </Button>
        </div>
      )}
      <StatusMessage status={status} />
    </Card>
  );
}

function TeamPage() {
  const navigate = useNavigate();
  const { tab = "people" } = Route.useSearch();
  const { isLoading, isAuthenticated } = useConvexAuth();
  const membershipError = useGithubTeamMemberships(isAuthenticated);
  const teams = useQuery(api.teams.getMyTeams, isAuthenticated ? {} : "skip");
  const [selectedTeamId, setSelectedTeamId] = useState<string | null>(null);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) navigate({ to: "/login" });
  }, [isLoading, isAuthenticated, navigate]);

  useEffect(() => {
    if (
      teams &&
      (!selectedTeamId || !teams.some((team: { teamId: string }) => team.teamId === selectedTeamId))
    ) {
      setSelectedTeamId(teams[0]?.teamId ?? null);
    }
  }, [teams, selectedTeamId]);

  if (isLoading || !isAuthenticated || teams === undefined) {
    return (
      <div className="grid min-h-screen place-items-center">
        <Loader2 className="size-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const activeTeam =
    teams.find((t: { teamId: string }) => t.teamId === selectedTeamId) ?? teams[0] ?? null;
  const isPm = activeTeam?.role === "pm";

  return (
    <AppShell title="Team" description="People, shared updates and team settings in one place.">
      <div className="max-w-4xl space-y-5">
        {membershipError && (
          <p role="status" className="text-sm text-muted-foreground">
            {membershipError}
          </p>
        )}
        {teams.length > 1 && (
          <div className="flex flex-wrap gap-2">
            {teams.map((t: { teamId: string; name: string }) => (
              <button
                key={t.teamId}
                type="button"
                onClick={() => setSelectedTeamId(t.teamId)}
                className={cn(
                  "rounded-full border px-3 py-1 text-sm",
                  t.teamId === selectedTeamId
                    ? "border-primary bg-accent text-accent-foreground"
                    : "border-border text-muted-foreground",
                )}
              >
                {t.name}
              </button>
            ))}
          </div>
        )}

        {!activeTeam && <CreateTeamCard onCreated={(teamId) => setSelectedTeamId(teamId)} />}

        {activeTeam && (
          <Tabs
            key={activeTeam.teamId}
            value={tab}
            onValueChange={(value) =>
              void navigate({ to: "/team", search: { tab: value as TeamTab } })
            }
            className="min-w-0 space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <h2 className="min-w-0 break-words text-2xl font-semibold">{activeTeam.name}</h2>
              <TabsList
                aria-label="Team sections"
                className="grid h-auto w-full grid-cols-3 sm:w-auto"
              >
                <TabsTrigger value="people" className="min-h-11">
                  People
                </TabsTrigger>
                <TabsTrigger value="activity" className="min-h-11">
                  Activity
                </TabsTrigger>
                <TabsTrigger value="manage" className="min-h-11">
                  Manage
                </TabsTrigger>
              </TabsList>
            </div>
            <TabsContent value="people" className="space-y-5">
              <TeamRosterCard teamId={activeTeam.teamId} />
              <TeamPeopleUpdates
                key={activeTeam.teamId}
                teamId={activeTeam.teamId as Id<"teams">}
              />
            </TabsContent>
            <TabsContent value="activity" className="space-y-5">
              {isPm ? (
                <MemberOverviewCard key={activeTeam.teamId} teamId={activeTeam.teamId} />
              ) : (
                <Card
                  title="Team activity"
                  description="Team-wide metrics are available to the project manager."
                  icon={Users}
                >
                  <p className="text-muted-foreground">
                    Your shared check-ins are in People. Your personal activity stays available on
                    your dashboard.
                  </p>
                  <Button asChild variant="outline" className="mt-4 min-h-11">
                    <Link to="/dashboard" search={{ view: "analytics" }}>
                      View your activity
                    </Link>
                  </Button>
                </Card>
              )}
            </TabsContent>
            {/* Keep existing auto-sync initialization mounted when People is selected. */}
            <TabsContent value="manage" forceMount hidden={tab !== "manage"} className="space-y-5">
              {isPm ? (
                <>
                  <TeamGithubRepoCard
                    teamId={activeTeam.teamId}
                    currentRepo={activeTeam.githubRepoFullName}
                  />
                  <GithubCollaboratorSync
                    teamId={activeTeam.teamId as Id<"teams">}
                    repo={activeTeam.githubRepoFullName}
                  />
                  <InviteMemberCard teamId={activeTeam.teamId} />
                </>
              ) : (
                <p className="text-muted-foreground">
                  Only the project manager can change this team's repository, collaborator sync or
                  invitations.
                </p>
              )}
              <details className="rounded-xl border border-border/60 bg-card p-4">
                <summary className="min-h-11 cursor-pointer py-3 font-medium">
                  Create another team
                </summary>
                <CreateTeamCard
                  onCreated={(teamId) => {
                    setSelectedTeamId(teamId);
                    void navigate({ to: "/team", search: { tab: "people" } });
                  }}
                />
              </details>
              {isPm && (
                <details className="rounded-xl border border-border/60 bg-card p-4">
                  <summary className="min-h-11 cursor-pointer py-3 font-medium">
                    Delete this team
                  </summary>
                  <DeleteTeamCard
                    teamId={activeTeam.teamId}
                    onDeleted={() => {
                      setSelectedTeamId(null);
                      void navigate({ to: "/team", search: { tab: "people" } });
                    }}
                  />
                </details>
              )}
            </TabsContent>
          </Tabs>
        )}
      </div>
    </AppShell>
  );
}
