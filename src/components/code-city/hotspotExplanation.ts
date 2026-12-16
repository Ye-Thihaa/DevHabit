import type { CityBuilding } from "./useCityLayout";
export function explainHotspot(building: CityBuilding): string {
  const changes = building.commitsByWeek.reduce((sum, week) => sum + week.value, 0);
  return `${building.name} has a demo bug density of ${building.bugDensity.toFixed(2)}, ${changes} changes across the displayed dataset, and ${Math.round(building.testCoverage * 100)}% test coverage. ${building.hotspot ? "Frequent changes and higher problem density make this a place to inspect together." : "This area is not currently flagged as a hotspot."} These are seeded or simulated signals, not confirmed defects. Start by reviewing recent changes and adding focused tests.`;
}
