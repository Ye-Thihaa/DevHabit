import { useState } from "react";
import { UserRound } from "lucide-react";
import type { MemberActivity } from "./teamTypes";

function Portrait({ member }: { member: MemberActivity }) {
  const [failed, setFailed] = useState(false);
  return failed || !member.avatarUrl ? (
    <span
      className="grid h-8 w-8 shrink-0 place-items-center rounded-full"
      style={{ backgroundColor: `${member.color}22`, color: member.color }}
    >
      <UserRound className="h-4 w-4" aria-hidden="true" />
    </span>
  ) : (
    <img
      src={member.avatarUrl}
      alt=""
      loading="lazy"
      onError={() => setFailed(true)}
      className="h-8 w-8 shrink-0 rounded-full"
    />
  );
}
export function TeamRoster({
  members,
  selectedLogin,
  loading,
  onSelect,
}: {
  members: MemberActivity[];
  selectedLogin: string | null;
  loading: boolean;
  onSelect: (login: string) => void;
}) {
  return (
    <section
      className="min-w-0 rounded-xl border border-border bg-card px-3 py-2"
      aria-label="Team roster"
    >
      {loading && (
        <p role="status" className="p-2 text-sm text-muted-foreground">
          Loading the team…
        </p>
      )}
      {!loading && !members.length && (
        <p className="p-2 text-sm text-muted-foreground">
          Add your real team members in team.json to begin.
        </p>
      )}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <h2 className="shrink-0 pr-2 text-sm font-semibold">
          Builders <span className="text-muted-foreground">{members.length}</span>
        </h2>
        {members.map((member) => (
          <button
            key={member.login}
            type="button"
            aria-pressed={selectedLogin === member.login}
            onClick={() => onSelect(member.login)}
            className={`flex min-h-11 shrink-0 items-center gap-2 rounded-lg px-3 py-1.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${selectedLogin === member.login ? "bg-primary/20 text-foreground" : "hover:bg-muted"}`}
          >
            <Portrait member={member} />
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold">{member.displayName}</span>
              <span className="block truncate text-[10px] text-muted-foreground">
                {member.isDemo ? "Demo character" : "GitHub member"}
              </span>
            </span>
          </button>
        ))}
      </div>
      {members.length > 24 && (
        <p className="mt-3 text-xs text-muted-foreground">
          The scene shows the first 24 names alphabetically. Every member is available here.
        </p>
      )}
    </section>
  );
}
