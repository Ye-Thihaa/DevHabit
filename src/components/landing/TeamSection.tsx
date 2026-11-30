import { useEffect, useState } from "react";
import { z } from "zod";
import { ArrowUpRight } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import localTeam from "../code-city/team.json";
import type { TeamMember } from "../code-city/teamTypes";
import { copy } from "./copy";
import { Reveal } from "./Reveal";

const responseSchema = z.object({
  members: z.array(
    z.object({ login: z.string(), avatarUrl: z.string().url(), profileUrl: z.string().url() }),
  ),
});

export function TeamSection() {
  const [members, setMembers] = useState<TeamMember[]>(localTeam);
  const [waving, setWaving] = useState<string | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/team", { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) return;
        const parsed = responseSchema.safeParse(await response.json());
        if (!parsed.success || controller.signal.aborted) return;
        const remote = new Map(
          parsed.data.members.map((member) => [member.login.toLowerCase(), member]),
        );
        setMembers(
          localTeam.map((member) => {
            const match = remote.get(member.login.toLowerCase());
            return match
              ? { ...member, avatarUrl: match.avatarUrl, profileUrl: match.profileUrl }
              : member;
          }),
        );
      })
      .catch(() => {
        /* The five public local profiles remain visible. */
      });
    return () => controller.abort();
  }, []);
  return (
    <section className="landing-section" aria-labelledby="landing-team-title">
      <Reveal>
        <div className="landing-section-heading">
          <h2 id="landing-team-title">{copy.team.title}</h2>
          <p>{copy.team.body}</p>
        </div>
      </Reveal>
      <div className="landing-team-grid">
        {members.map((member) => (
          <Reveal key={member.login}>
            <article
              className={`landing-member ${waving === member.login ? "landing-member-waving" : ""}`}
            >
              <button
                type="button"
                className="landing-member-portrait"
                aria-label={`${copy.team.wave} ${member.displayName}`}
                onClick={() => setWaving(member.login)}
                onAnimationEnd={() => setWaving(null)}
              >
                <Avatar className="size-20">
                  <AvatarImage src={member.avatarUrl} alt="" loading="lazy" />
                  <AvatarFallback>
                    {member.displayName
                      .split(" ")
                      .slice(0, 2)
                      .map((word) => word[0])
                      .join("")}
                  </AvatarFallback>
                </Avatar>
              </button>
              <h3>{member.displayName}</h3>
              <p>{copy.team.lines[member.login] ?? copy.team.fallback}</p>
              <a
                href={member.profileUrl}
                target="_blank"
                rel="noreferrer"
                aria-label={`${member.displayName} · ${copy.team.profile}`}
              >
                {copy.team.profile}
                <ArrowUpRight size={15} aria-hidden="true" />
              </a>
            </article>
          </Reveal>
        ))}
      </div>
    </section>
  );
}
