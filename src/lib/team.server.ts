import "@tanstack/react-start/server-only";
import localTeam from "@/components/code-city/team.json";
import type { TeamMember, TeamResponse } from "@/components/code-city/teamTypes";

let cache: { key: string; expires: number; value: TeamResponse } | undefined;
let pending: Promise<TeamResponse> | undefined;

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : null;
}
function member(value: unknown): TeamMember | null {
  const row = record(value);
  if (!row || typeof row.login !== "string" || row.type === "Bot") return null;
  return {
    login: row.login,
    displayName: typeof row.name === "string" ? row.name : row.login,
    avatarUrl: typeof row.avatar_url === "string" ? row.avatar_url : "",
    profileUrl: `https://github.com/${encodeURIComponent(row.login)}`,
    contributions: typeof row.contributions === "number" ? row.contributions : 0,
  };
}

export async function getTeam(): Promise<TeamResponse> {
  const repo = process.env.GITHUB_REPO ?? "";
  const token = process.env.GITHUB_TOKEN;
  const key = `${repo}:${Boolean(token)}`;
  if (cache?.key === key && cache.expires > Date.now()) return cache.value;
  if (pending) return pending;
  pending = (async (): Promise<TeamResponse> => {
    const fallback = (notice: string): TeamResponse => ({
      members: localTeam,
      source: "local",
      notice,
    });
    try {
      if (!/^[\w.-]+\/[\w.-]+$/.test(repo))
        return fallback("Set GITHUB_REPO to load the repository team.");
      const headers: Record<string, string> = {
        Accept: "application/vnd.github+json",
        "User-Agent": "DevHabit-Team",
        "X-GitHub-Api-Version": "2022-11-28",
      };
      if (token) headers.Authorization = `Bearer ${token}`;
      const request = async (path: string): Promise<unknown> => {
        const response = await fetch(`https://api.github.com/${path}`, {
          headers,
          signal: AbortSignal.timeout(7000),
        });
        if (!response.ok) throw new Error(`GitHub HTTP ${response.status}`);
        return response.json();
      };
      const list = async (kind: string): Promise<TeamMember[]> => {
        const result: TeamMember[] = [];
        // Bound work per request; up to 1,000 identities, in GitHub's paginated order.
        for (let page = 1; page <= 10; page++) {
          const rows = await request(`repos/${repo}/${kind}?per_page=100&page=${page}`);
          if (!Array.isArray(rows)) throw new Error("Unexpected GitHub response");
          result.push(
            ...rows.flatMap((row: unknown) => {
              const parsed = member(row);
              return parsed ? [parsed] : [];
            }),
          );
          if (rows.length < 100) break;
        }
        return result;
      };
      const contributors = await list("contributors");
      let collaborators: TeamMember[] = [];
      let notice: string | null = null;
      if (token) {
        try {
          collaborators = await list("collaborators");
        } catch {
          notice = "Showing contributors; collaborator access was unavailable.";
        }
      }
      const merged = new Map(collaborators.map((person) => [person.login, person]));
      contributors.forEach((person) => merged.set(person.login, person));
      if (!merged.size) return fallback("No GitHub members were returned.");
      // The project's five builders are authoritative. GitHub enriches those
      // identities but cannot add bots, alternate accounts or unrelated contributors.
      const byLogin = new Map(
        [...merged.values()].map((person) => [person.login.toLowerCase(), person]),
      );
      const members: TeamMember[] = localTeam.map((person) => ({
        ...person,
        ...byLogin.get(person.login.toLowerCase()),
        login: person.login,
        displayName: person.displayName,
      }));
      // Profiles are context only. Limit profile enrichment to avoid exhausting rate limits.
      await Promise.all(
        members.slice(0, 24).map(async (person) => {
          try {
            const profile = record(await request(`users/${encodeURIComponent(person.login)}`));
            if (typeof profile?.avatar_url === "string") person.avatarUrl = profile.avatar_url;
          } catch {
            /* login remains the display fallback */
          }
        }),
      );
      return { members, source: "github", notice };
    } catch {
      return fallback("GitHub is unavailable or rate limited. The local team is ready to explore.");
    }
  })();
  try {
    const value = await pending;
    cache = { key, expires: Date.now() + 600_000, value };
    return value;
  } finally {
    pending = undefined;
  }
}
