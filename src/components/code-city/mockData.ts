import type {
  CodeCityData,
  DeveloperNode,
  FileNode,
  ModuleNode,
  RepoNode,
  WeeklyBucket,
} from "./types";
import teamMembers from "./team.json";

const REPO_NAMES = ["DevHabit"];
const MODULE_NAMES = [
  "convex/analytics",
  "convex/auth",
  "convex/github",
  "convex/wakatime",
  "convex/leetcode",
  "convex/teams",
  "convex/profile",
  "convex/weeklySummary",
  "convex/burnout",
  "convex/achievements",
  "convex/commitCoach",
  "src/components/dashboard",
  "src/components/code-city",
  "src/components/ui",
  "src/components/app-shell",
  "src/components/app-sidebar",
  "src/components/theme-toggle",
  "src/routes/dashboard",
  "src/routes/log",
  "src/routes/settings",
  "src/routes/about",
  "src/routes/login",
  "src/routes/join-team",
  "src/lib",
];
const DEVELOPER_NAMES = teamMembers.map((member) => member.displayName);

function seededRandom(seed: number) {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

function weekLabel(index: number): string {
  const date = new Date(Date.UTC(2026, 0, 5 + index * 7));
  return date.toISOString().slice(0, 10);
}

function series(
  random: () => number,
  weeks: string[],
  base: number,
  spread: number,
): WeeklyBucket[] {
  return weeks.map((weekStart, index) => ({
    weekStart,
    value: Math.max(
      0,
      Math.round(base + random() * spread + Math.sin(index * 0.9) * spread * 0.18),
    ),
  }));
}

function makeFile(random: () => number, repoId: string, moduleId: string, index: number): FileNode {
  return {
    id: `${moduleId}-file-${index}`,
    name: `${repoId}/${moduleId}/file-${index + 1}.ts`,
    linesChanged: Math.round(30 + random() * 420),
    complexity: Math.round((4 + random() * 30) * 10) / 10,
    testCoverage: Math.round((0.35 + random() * 0.6) * 100) / 100,
    bugDensity: Math.round(random() * 0.75 * 100) / 100,
  };
}

function makeModule(
  random: () => number,
  repoId: string,
  moduleName: string,
  weeks: string[],
  moduleIndex: number,
): ModuleNode {
  const id = `${repoId}-${moduleName}`;
  const fileCount = 4 + Math.floor(random() * 15);
  const files = Array.from({ length: fileCount }, (_, index) =>
    makeFile(random, repoId, id, index),
  );
  const linesChanged = files.reduce((sum, file) => sum + file.linesChanged, 0);
  const complexity = Math.round(files.reduce((sum, file) => sum + file.complexity, 0) * 10) / 10;
  const testCoverage =
    Math.round((files.reduce((sum, file) => sum + file.testCoverage, 0) / fileCount) * 100) / 100;
  const bugDensity =
    Math.round((files.reduce((sum, file) => sum + file.bugDensity, 0) / fileCount) * 100) / 100;

  return {
    id,
    name: moduleName,
    repoId,
    linesChanged,
    complexity,
    testCoverage,
    bugDensity: moduleIndex % 6 === 0 ? Math.max(0.65, bugDensity) : bugDensity,
    fileCount,
    commitsByWeek: series(random, weeks, 2 + moduleIndex * 1.2, 15 + moduleIndex * 2),
    topContributors: [
      DEVELOPER_NAMES[moduleIndex % DEVELOPER_NAMES.length] ?? "Unknown",
      DEVELOPER_NAMES[(moduleIndex + 2) % DEVELOPER_NAMES.length] ?? "Unknown",
    ],
    files,
  };
}

export function generateMockCodeCityData(seed = 42): CodeCityData {
  const random = seededRandom(seed);
  const weeks = Array.from({ length: 12 }, (_, index) => weekLabel(index));
  const repos: RepoNode[] = REPO_NAMES.map((repoName, repoIndex) => ({
    id: repoName,
    name: repoName,
    modules: MODULE_NAMES.map((moduleName, moduleIndex) =>
      makeModule(random, repoName, moduleName, weeks, repoIndex + moduleIndex),
    ),
  }));
  const developers: DeveloperNode[] = DEVELOPER_NAMES.map((name, index) => ({
    id: teamMembers[index]?.login ?? `developer-${index}`,
    name,
    commitsByWeek: series(random, weeks, 4 + index * 2, 24),
    modulesTouched: repos
      .flatMap((repo) => repo.modules)
      .filter((_, moduleIndex) => (moduleIndex + index) % 4 === 0)
      .map((module) => module.id),
  }));

  return { weeks, repos, developers };
}
