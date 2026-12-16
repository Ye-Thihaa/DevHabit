import { generateMockCodeCityData } from "../code-city/mockData";
import { skylinePalette } from "./palette";
const modules = generateMockCodeCityData(42).repos.flatMap((repo) => repo.modules);
export const skyline = Array.from({ length: 32 }, (_, index) => {
  const module = modules[index % modules.length]!;
  return {
    ...module,
    id: `hero-${index}`,
    x: ((index % 8) - 3.5) * 2.9,
    z: (Math.floor(index / 8) - 1.5) * 2.9,
    width: 1.25 + module.fileCount * 0.025,
    depth: 1.25 + module.fileCount * 0.025,
    height: 1.2 + module.linesChanged / 750,
    color: skylinePalette.buildings[index % skylinePalette.buildings.length]!,
    hotspot: false,
  };
});

export const miniBuildings = skyline.slice(0, 12).map((building, index) => ({
  ...building,
  x: ((index % 4) - 1.5) * 2.3,
  z: (Math.floor(index / 4) - 1) * 2.3,
  height: 0.6 + building.height * 0.45,
}));
