import type { MemberActivity, MemberWeek, TeamMember } from "./teamTypes";

export function loginRandom(login: string) {
  let seed = 2166136261;
  for (const char of login.toLowerCase()) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619);
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let value = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}
export function seededActivity(
  member: TeamMember,
  weeks: string[],
  moduleIds: string[],
): MemberActivity {
  const random = loginRandom(member.login);
  const color =
    ["#38bdf8", "#fbbf24", "#a78bfa", "#34d399", "#fb7185"][Math.floor(random() * 5)] ?? "#38bdf8";
  const home = Math.floor(random() * Math.max(1, moduleIds.length));
  return {
    ...member,
    color,
    weeks: weeks.map((weekStart, weekIndex) => {
      const sprint = 0.65 + (Math.sin(weekIndex * 0.8 + home) + 1) * 0.45;
      const commits = Math.round((5 + random() * 45) * sprint);
      return {
        weekStart,
        commits,
        prsOpened: 1 + Math.floor(random() * 8),
        prsReviewed: 1 + Math.floor(random() * 12),
        avgReviewHours: Math.round((1 + random() * 20) * 10) / 10,
        linesChanged: commits * (12 + Math.floor(random() * 60)),
        streakDays: 1 + Math.floor(random() * 7),
        modulesTouched: [
          ...new Set(
            Array.from(
              { length: 2 + Math.floor(random() * 5) },
              (_, index) =>
                moduleIds[(home + Math.floor(weekIndex / 3) * 3 + index) % moduleIds.length],
            ).filter((id): id is string => Boolean(id)),
          ),
        ],
      };
    }),
  };
}
export function earnedBadges(weeks: MemberWeek[]): string[] {
  return [
    ...(weeks.reduce((sum, week) => sum + week.prsReviewed, 0) >= 12 ? ["Review Hero"] : []),
    ...(weeks.some((week) => week.streakDays >= 7) ? ["Streak Master"] : []),
    ...(new Set(weeks.flatMap((week) => week.modulesTouched)).size >= 4
      ? ["Project Explorer"]
      : []),
  ];
}
