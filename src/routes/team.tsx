import { createFileRoute, useNavigate } from "@tanstack/react-router";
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

export const Route = createFileRoute("/team")({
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

function StatusMessage({ status }: { status: { kind: "success" | "error"; message: string } | null }) {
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
      const joinUrl = `${window.location.origin}/join-team?token=${inviteToken}`;
      const result = await sendInviteEmail({ teamId: teamId as never, inviteToken, joinUrl });
      setEmail("");
      if (result.sent) {
        setStatus({ kind: "success", message: `Invite emailed to ${email.trim()}.` });
      } else {
        // No RESEND_API_KEY configured on this deployment — hand the PM the
        // link directly rather than pretending an email went out.
        setJoinLink(joinUrl);
        setStatus({
          kind: "success",
          message: "Invite created. Email sending isn't configured yet — share this link directly:",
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
      await linkGithubRepo({ teamId: teamId as never, ownerRepo: ownerRepo.trim() });
      setStatus({ kind: "success", message: `Linked ${ownerRepo.trim()}.` });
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
      description="Uses this deployment's shared GITHUB_TOKEN — a created repo belongs to that token's account, not literally to you."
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
            <Label htmlFor="owner-repo">owner/repo</Label>
            <Input
              id="owner-repo"
              className="font-mono"
              placeholder="acme/widgets"
              value={ownerRepo}
              onChange={(e) => setOwnerRepo(e.target.value)}
            />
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
    <Card title="Roster" description="Who's on the team, and whether their invite has been accepted." icon={Users}>
      {roster === undefined ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : roster.length === 0 ? (
        <p className="text-sm text-muted-foreground">No members yet.</p>
      ) : (
        <ul className="space-y-2">
          {roster.map((m: { email: string; role: string; status: string }) => (
            <li
              key={m.email}
              className="flex flex-wrap items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm"
            >
              <span className="min-w-0 flex-1 truncate">{m.email}</span>
              <Badge variant={m.role === "pm" ? "default" : "secondary"}>{m.role}</Badge>
              <Badge variant={m.status === "active" ? "outline" : "secondary"}>{m.status}</Badge>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function MemberOverviewCard({ teamId }: { teamId: string }) {
  const overview = useQuery(api.teams.getTeamOverview, { teamId: teamId as never });

  return (
    <Card
      title="Member overview"
      description={
        overview
          ? `Last ${overview.windowDays} days — measured activity and burnout risk level only. Self-reported fields (sleep, coffee, difficulty) and the raw burnout score never appear here.`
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
                  Coding hours {overview.repoShortName ? `(${overview.repoShortName})` : "(all projects)"}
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
                  commits: number;
                  codingHours: number;
                  codingHoursScope: "repo" | "all";
                  reviews: number;
                  daysActive: number;
                  burnoutLevel: string | null;
                }) => (
                <tr key={m.email} className="border-t border-border">
                  <td className="py-2 pr-4">{m.email}</td>
                  <td className="py-2 pr-4 font-mono">{m.commits}</td>
                  <td className="py-2 pr-4 font-mono">{m.codingHours.toFixed(1)}h</td>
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
              ))}
            </tbody>
          </table>
          {overview.repoShortName && (
            <p className="mt-3 text-xs text-muted-foreground">
              Coding hours are scoped to the &ldquo;{overview.repoShortName}&rdquo; WakaTime project.
              Commits stay a total across all of each member's repos — GitHub sync doesn't record
              which repo a commit belongs to on a given day, only the day's total, so that figure
              can't be scoped the same way yet.
            </p>
          )}
        </div>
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
        <Button variant="outline" className="text-destructive hover:text-destructive" onClick={() => setConfirming(true)}>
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
  const { isLoading, isAuthenticated } = useConvexAuth();
  const teams = useQuery(api.teams.getMyTeams, isAuthenticated ? {} : "skip");
  const [selectedTeamId, setSelectedTeamId] = useState<string | null>(null);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) navigate({ to: "/login" });
  }, [isLoading, isAuthenticated, navigate]);

  useEffect(() => {
    if (teams && teams.length > 0 && !selectedTeamId) {
      setSelectedTeamId(teams[0].teamId);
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
    teams.find((t: { teamId: string }) => t.teamId === selectedTeamId) ?? null;
  const isPm = activeTeam?.role === "pm";

  return (
    <AppShell title="Team" description="Project-manager view — measured activity and burnout level, nothing self-reported.">
      <div className="max-w-4xl space-y-5">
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

        <CreateTeamCard onCreated={(teamId) => setSelectedTeamId(teamId)} />

        {activeTeam && (
          <>
            <TeamRosterCard teamId={activeTeam.teamId} />
            {isPm && <InviteMemberCard teamId={activeTeam.teamId} />}
            {isPm && (
              <TeamGithubRepoCard teamId={activeTeam.teamId} currentRepo={activeTeam.githubRepoFullName} />
            )}
            {isPm && <MemberOverviewCard teamId={activeTeam.teamId} />}
            {isPm && (
              <DeleteTeamCard
                teamId={activeTeam.teamId}
                onDeleted={() => setSelectedTeamId(null)}
              />
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}
