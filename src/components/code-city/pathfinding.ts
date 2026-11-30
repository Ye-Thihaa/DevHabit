export type Footprint = { id: string; x: number; z: number; width: number; depth: number };
export type Waypoint = {
  id: string;
  x: number;
  z: number;
  kind: "street" | "door" | "bench" | "plaza";
  moduleId?: string;
};
export type WalkGraph = {
  nodes: Record<string, Waypoint>;
  edges: Record<string, string[]>;
  doors: Record<string, string>;
  benches: string[];
  plaza: string | null;
  footprints: Footprint[];
};
export const CITIZEN_CLEARANCE = 0.18;

/** Closed slab intersection against expanded footprints. This checks the whole
 * segment, not just endpoints, so a route cannot cut through a tower or corner. */
export function segmentIsWalkable(
  a: Pick<Waypoint, "x" | "z">,
  b: Pick<Waypoint, "x" | "z">,
  buildings: Footprint[],
  clearance = CITIZEN_CLEARANCE,
): boolean {
  return buildings.every((building) => {
    let enter = 0;
    let exit = 1;
    for (const [origin, delta, min, max] of [
      [
        a.x,
        b.x - a.x,
        building.x - building.width / 2 - clearance,
        building.x + building.width / 2 + clearance,
      ],
      [
        a.z,
        b.z - a.z,
        building.z - building.depth / 2 - clearance,
        building.z + building.depth / 2 + clearance,
      ],
    ] as const) {
      if (Math.abs(delta) < 1e-9) {
        if (origin < min || origin > max) return true;
      } else {
        const t1 = (min - origin) / delta;
        const t2 = (max - origin) / delta;
        enter = Math.max(enter, Math.min(t1, t2));
        exit = Math.min(exit, Math.max(t1, t2));
        if (enter > exit) return true;
      }
    }
    return false;
  });
}

/** Rectilinear streets run between rows/columns of the existing grid. Doors
 * connect to the first street beyond the building's front. Every edge is checked
 * against all footprints; irregular/overlapping future layouts fail closed. */
export function buildWalkGraph(footprints: Footprint[]): WalkGraph {
  const graph: WalkGraph = {
    nodes: {},
    edges: {},
    doors: {},
    benches: [],
    plaza: null,
    footprints,
  };
  if (!footprints.length) return graph;
  const centersX = [...new Set(footprints.map((b) => b.x))].sort((a, b) => a - b);
  const centersZ = [...new Set(footprints.map((b) => b.z))].sort((a, b) => a - b);
  const lanes = (centers: number[], min: number, max: number) => [
    min - 0.8,
    ...centers.slice(1).map((c, i) => (c + (centers[i] ?? c)) / 2),
    max + 0.8,
  ];
  const xs = lanes(
    centersX,
    Math.min(...footprints.map((b) => b.x - b.width / 2)),
    Math.max(...footprints.map((b) => b.x + b.width / 2)),
  );
  const zs = lanes(
    centersZ,
    Math.min(...footprints.map((b) => b.z - b.depth / 2)),
    Math.max(...footprints.map((b) => b.z + b.depth / 2)),
  );
  const add = (node: Waypoint) => {
    graph.nodes[node.id] = node;
    graph.edges[node.id] = [];
  };
  const connect = (a: string, b: string) => {
    const from = graph.nodes[a];
    const to = graph.nodes[b];
    if (from && to && segmentIsWalkable(from, to, footprints)) {
      if (!graph.edges[a]?.includes(b)) graph.edges[a]?.push(b);
      if (!graph.edges[b]?.includes(a)) graph.edges[b]?.push(a);
    }
  };
  xs.forEach((x, i) => zs.forEach((z, j) => add({ id: `street:${i}:${j}`, x, z, kind: "street" })));
  xs.forEach((_, i) =>
    zs.forEach((__, j) => {
      if (i) connect(`street:${i - 1}:${j}`, `street:${i}:${j}`);
      if (j) connect(`street:${i}:${j - 1}`, `street:${i}:${j}`);
    }),
  );
  footprints.forEach((building) => {
    const doorZ = building.z + building.depth / 2 + 0.26;
    const row = zs.findIndex((z) => z > doorZ);
    const left = Math.max(0, xs.findIndex((x) => x > building.x) - 1);
    const streetZ = zs[row];
    if (row < 0 || streetZ === undefined) return;
    const door = `door:${building.id}`;
    const junction = `junction:${building.id}`;
    add({ id: door, x: building.x, z: doorZ, kind: "door", moduleId: building.id });
    add({ id: junction, x: building.x, z: streetZ, kind: "street" });
    connect(door, junction);
    connect(junction, `street:${left}:${row}`);
    connect(junction, `street:${left + 1}:${row}`);
    graph.doors[building.id] = door;
  });
  const streets = Object.values(graph.nodes).filter(
    (node) => node.kind === "street" && (graph.edges[node.id]?.length ?? 0) > 0,
  );
  const centerX = ((centersX[0] ?? 0) + (centersX.at(-1) ?? 0)) / 2;
  const centerZ = ((centersZ[0] ?? 0) + (centersZ.at(-1) ?? 0)) / 2;
  const center = streets.sort(
    (a, b) => Math.hypot(a.x - centerX, a.z - centerZ) - Math.hypot(b.x - centerX, b.z - centerZ),
  )[0];
  if (center) graph.plaza = center.id;
  xs.slice(0, 4).forEach((x, i) => {
    const z = zs.at(-1) ?? 0;
    const id = `bench:${i}`;
    add({ id, x, z: z + 0.4, kind: "bench" });
    connect(id, `street:${i}:${zs.length - 1}`);
    graph.benches.push(id);
  });
  return graph;
}

/** Deterministic A*: ties retain insertion order. No simulation timers or RNG. */
export function shortestPath(graph: WalkGraph, start: string, goal: string): string[] {
  const target = graph.nodes[goal];
  if (!graph.nodes[start] || !target) return [];
  const open = new Set([start]);
  const cameFrom = new Map<string, string>();
  const cost = new Map([[start, 0]]);
  while (open.size) {
    let current = "";
    let score = Infinity;
    for (const id of open) {
      const node = graph.nodes[id];
      if (!node) continue;
      const candidate =
        (cost.get(id) ?? Infinity) + Math.hypot(node.x - target.x, node.z - target.z);
      if (candidate < score) {
        current = id;
        score = candidate;
      }
    }
    if (!current) return [];
    if (current === goal) {
      const path = [goal];
      while (cameFrom.has(path[0] ?? "")) path.unshift(cameFrom.get(path[0] ?? "") ?? start);
      return path;
    }
    open.delete(current);
    const node = graph.nodes[current];
    if (!node) continue;
    for (const next of graph.edges[current] ?? []) {
      const destination = graph.nodes[next];
      if (!destination) continue;
      const nextCost =
        (cost.get(current) ?? 0) + Math.hypot(destination.x - node.x, destination.z - node.z);
      if (nextCost < (cost.get(next) ?? Infinity)) {
        cost.set(next, nextCost);
        cameFrom.set(next, current);
        open.add(next);
      }
    }
  }
  return [];
}
export function nearestWaypoint(graph: WalkGraph, point: Pick<Waypoint, "x" | "z">): string | null {
  let best: string | null = null;
  let distance = Infinity;
  for (const node of Object.values(graph.nodes)) {
    const next = Math.hypot(node.x - point.x, node.z - point.z);
    if (
      next < distance &&
      (graph.edges[node.id]?.length ?? 0) &&
      segmentIsWalkable(point, node, graph.footprints)
    ) {
      distance = next;
      best = node.id;
    }
  }
  return best;
}
