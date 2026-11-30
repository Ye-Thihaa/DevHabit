import type { TeamMember } from "./teamTypes";

// Fictional exhibition characters. These are never sent by the GitHub team API.
export const demoCrew: TeamMember[] = [
  ["nova", "Thin Thu Win Aung"],
  ["atlas", "Thuriya ye naing"],
  ["pixel", "May thuzar khin"],
  ["echo", "Echo"],
  ["orbit", "Orbit"],
  ["scout", "Scout"],
].map(([id, name]) => ({
  login: `demo-${id}`,
  displayName: name ?? "Demo member",
  avatarUrl: "",
  profileUrl: "",
  contributions: 0,
  isDemo: true,
}));
