import team from "../src/components/code-city/team.json" with { type: "json" };

/** Edit banner wording here, then run npm run poster:export. */
export const posterCopy = {
  projectName: "DevHabit",
  platform: "Developer Performance Analytics",
  tagline: "See the work.\nBuild better, together.",
  repoUrl: "https://github.com/Ye-Thihaa/DevHabit",
  repoLabel: "github.com/Ye-Thihaa/DevHabit",
  screenshotAlt: "DevHabit analytics charts, coding habits, and team activity",
  dashboardCaption: "Activity, habits and teamwork — made clear.",
  frameLabel: "Your team, at a glance",
  features: [
    {
      title: "Team activity",
      icon: "flow",
    },
    { title: "Work habits", icon: "team" },
    { title: "What-if planning", icon: "plan" },
  ],
  teamPrinciple: "Built for teams. Never to rank people.",
  howTitle: "Three simple steps",
  steps: ["Connect repo", "Explore insights", "Plan improvements"],
  teamTitle: "Built together",
  team: team.map((member) => ({
    name: member.displayName,
    login: member.login,
    avatarUrl: member.avatarUrl,
    localAvatar: `/poster/assets/avatar-${member.login}.png`,
  })),
  scan: "Scan to explore",
  screenshot: {
    title: "Activity over time",
    subtitle: "Commits, pull requests and reviews",
    window: "90 days",
    statPeriod: "7 days",
    stats: [
      { label: "Coding hours", key: "codingHours" },
      { label: "Commits", key: "commits" },
      { label: "PR reviews", key: "reviews" },
    ],
  },
  todos: [],
} as const;
