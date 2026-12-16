export type HeightMetric = "linesChanged" | "complexity";
export type ColorMetric = "testCoverage" | "bugDensity";

export type WeeklyBucket = {
  weekStart: string;
  value: number;
};

export type FileNode = {
  id: string;
  name: string;
  linesChanged: number;
  complexity: number;
  testCoverage: number;
  bugDensity: number;
};

export type ModuleNode = {
  id: string;
  name: string;
  repoId: string;
  linesChanged: number;
  complexity: number;
  testCoverage: number;
  bugDensity: number;
  fileCount: number;
  commitsByWeek: WeeklyBucket[];
  topContributors: string[];
  files: FileNode[];
};

export type RepoNode = {
  id: string;
  name: string;
  modules: ModuleNode[];
};

export type DeveloperNode = {
  id: string;
  name: string;
  commitsByWeek: WeeklyBucket[];
  modulesTouched: string[];
};

export type CodeCityData = {
  weeks: string[];
  repos: RepoNode[];
  developers: DeveloperNode[];
};
