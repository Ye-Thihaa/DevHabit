import { describe, expect, it } from "vitest";
import { buildWalkGraph, segmentIsWalkable, shortestPath } from "./pathfinding";
import type { Footprint } from "./pathfinding";
import { citizenCameraOffset, citizenSightlineClear } from "./citizenCamera";

const buildings: Footprint[] = Array.from({ length: 24 }, (_, index) => ({
  id: `module-${index}`,
  x: (index % 5) * 2.9,
  z: Math.floor(index / 5) * 2.9,
  width: 1.3 + (index % 4) * 0.3,
  depth: 1.3 + (index % 4) * 0.3,
}));
describe("walkable Code City paths", () => {
  it("keeps the follow camera's view clear around tall buildings", () => {
    const obstacles = buildings.map((building) => ({ ...building, height: 12 }));
    const graph = buildWalkGraph(buildings);
    for (const node of Object.values(graph.nodes)) {
      const target = { x: node.x, y: 0.7, z: node.z };
      const offset = citizenCameraOffset(target, obstacles, { x: 4.5, y: 3.1, z: 4.5 });
      expect(
        citizenSightlineClear(
          target,
          { x: target.x + offset.x, y: target.y + offset.y, z: target.z + offset.z },
          obstacles,
        ),
      ).toBe(true);
    }
  });
  it("reaches every building door without crossing a footprint", () => {
    const graph = buildWalkGraph(buildings);
    expect(Object.keys(graph.doors)).toHaveLength(buildings.length);
    for (const destination of Object.values(graph.doors)) {
      const path = shortestPath(graph, graph.plaza ?? "", destination);
      expect(path.length).toBeGreaterThan(0);
      expect(path.at(-1)).toBe(destination);
      path.slice(1).forEach((id, index) => {
        const from = graph.nodes[path[index] ?? ""];
        const to = graph.nodes[id];
        expect(from && to && segmentIsWalkable(from, to, buildings)).toBe(true);
      });
    }
  });
  it("makes every generated edge safe, including bench and door access", () => {
    const graph = buildWalkGraph(buildings);
    for (const [id, neighbors] of Object.entries(graph.edges))
      for (const neighbor of neighbors)
        expect(segmentIsWalkable(graph.nodes[id]!, graph.nodes[neighbor]!, buildings)).toBe(true);
    for (const bench of graph.benches)
      expect(shortestPath(graph, graph.plaza ?? "", bench).at(-1)).toBe(bench);
  });
  it("rejects straight lines and corner shortcuts through a building", () => {
    const obstacle = [{ id: "tower", x: 0, z: 0, width: 2, depth: 2 }];
    expect(segmentIsWalkable({ x: -2, z: 0 }, { x: 2, z: 0 }, obstacle)).toBe(false);
    expect(segmentIsWalkable({ x: -2, z: 2 }, { x: 2, z: -2 }, obstacle)).toBe(false);
    expect(segmentIsWalkable({ x: -2, z: 1.5 }, { x: 2, z: 1.5 }, obstacle)).toBe(true);
  });
  it("is deterministic and handles empty, single-building and invalid requests", () => {
    expect(buildWalkGraph([]).plaza).toBeNull();
    const graph = buildWalkGraph(buildings.slice(0, 1));
    const door = Object.values(graph.doors)[0] ?? "";
    expect(shortestPath(graph, graph.plaza ?? "", door)).toEqual(
      shortestPath(graph, graph.plaza ?? "", door),
    );
    expect(shortestPath(graph, "missing", door)).toEqual([]);
    expect(shortestPath(graph, door, door)).toEqual([door]);
  });
});
