import type { CityEvent } from "./events";
import type { MemberActivity } from "./teamTypes";
export const MAX_CITIZENS = 80;
export const CITIZEN_COLORS = [
  "#38bdf8",
  "#a78bfa",
  "#34d399",
  "#fbbf24",
  "#fb7185",
  "#fb923c",
  "#67e8f9",
  "#e879f9",
] as const;
export type VisitorCitizen = { id: string; name: string; colorIndex: number; hat: boolean };
export type CitizenDefinition = {
  id: string;
  name: string;
  color: string;
  hat: boolean;
  backpack: boolean;
  kind: "team" | "demo" | "town" | "visitor";
  avatarUrl: string;
  memberLogin: string | null;
};
export type CitizenTask = { kind: "deliver" | "review" | "fix"; moduleId: string; eventId: string };
export type CitizenInfo = CitizenDefinition & { destination: string; activity: string };
export function sanitizeCitizenName(value: string): string {
  return value
    .normalize("NFKC")
    .replace(/[<>]/g, "")
    .split("")
    .filter((character) => character.charCodeAt(0) >= 32 && character.charCodeAt(0) !== 127)
    .join("")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 24);
}
export function eventToCitizenTask(event: CityEvent): CitizenTask | null {
  if (event.kind === "issue") return null; // An issue is a request, not a completed fix.
  return {
    kind: event.kind === "fix" ? "fix" : event.kind === "review" ? "review" : "deliver",
    moduleId: event.moduleId,
    eventId: event.id,
  };
}
export function effectiveTownCount(
  requested: number,
  lowDetail: boolean,
  reviewers: number,
  load: number,
): number {
  if (lowDetail) return Math.min(8, Math.max(0, Math.round(requested)));
  return Math.min(
    40,
    Math.max(
      20,
      Math.round(
        requested + Math.max(0, reviewers - 2) + (Math.max(0.5, Math.min(2, load)) - 1) * 8,
      ),
    ),
  );
}
export function createCitizenDefinitions(
  members: MemberActivity[],
  visitors: VisitorCitizen[],
  townCount: number,
): CitizenDefinition[] {
  const team: CitizenDefinition[] = [...members]
    .sort((a, b) => Number(Boolean(a.isDemo)) - Number(Boolean(b.isDemo)))
    .slice(0, 24)
    .map((member) => ({
      id: `team:${member.login}`,
      name: member.displayName,
      color: member.color,
      hat: false,
      backpack: true,
      kind: member.isDemo ? "demo" : "team",
      avatarUrl: member.avatarUrl,
      memberLogin: member.login,
    }));
  const guests: CitizenDefinition[] = visitors.slice(0, 10).map((visitor) => ({
    id: visitor.id,
    name: sanitizeCitizenName(visitor.name) || "Visitor",
    color: CITIZEN_COLORS[visitor.colorIndex] ?? CITIZEN_COLORS[0],
    hat: visitor.hat,
    backpack: false,
    kind: "visitor",
    avatarUrl: "",
    memberLogin: null,
  }));
  const town: CitizenDefinition[] = Array.from(
    { length: Math.min(40, Math.max(0, townCount)) },
    (_, i) => ({
      id: `town:${i}`,
      name: `Neighbor ${i + 1}`,
      color: CITIZEN_COLORS[i % CITIZEN_COLORS.length] ?? CITIZEN_COLORS[0],
      hat: i % 3 === 0,
      backpack: i % 4 === 0,
      kind: "town",
      avatarUrl: "",
      memberLogin: null,
    }),
  );
  return [...team, ...guests, ...town].slice(0, MAX_CITIZENS);
}
export function describeCitizenTask(task: CitizenTask | null, moduleName: string): string {
  return task
    ? `Heading to ${moduleName} ${task.kind === "fix" ? "to help with a demo bug" : task.kind === "review" ? "for a buddy check" : "with a box of changes"}`
    : `Strolling to ${moduleName}`;
}
