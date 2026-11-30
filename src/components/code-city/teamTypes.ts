export type TeamMember = {
  login: string;
  displayName: string;
  avatarUrl: string;
  profileUrl: string;
  contributions: number;
  isDemo?: boolean;
};
export type TeamResponse = {
  members: TeamMember[];
  source: "github" | "local";
  notice: string | null;
};
export type MemberWeek = {
  weekStart: string;
  commits: number;
  prsOpened: number;
  prsReviewed: number;
  avgReviewHours: number;
  linesChanged: number;
  streakDays: number;
  modulesTouched: string[];
};
export type MemberActivity = TeamMember & { weeks: MemberWeek[]; color: string };
export type TeamMode = "city" | "galaxy" | "split";
export type CameraCommand = {
  id: number;
  action: "zoomIn" | "zoomOut" | "left" | "right" | "celebrate";
};
export type TeamCelebration = { login: string; label: string; weekIndex: number };
export type TeamPoint = { member: MemberActivity; position: [number, number, number] };
export type TeamLink = {
  from: [number, number, number];
  to: [number, number, number];
  color: string;
};
export type TeamDataProvider = {
  loadMembers: (signal: AbortSignal) => Promise<TeamResponse>;
  activityFor: (member: TeamMember, weeks: string[], moduleIds: string[]) => MemberActivity;
};
