import { useEffect, useMemo, useRef } from "react";
import { loginRandom } from "./seededMetrics";
import { buildWalkGraph, nearestWaypoint, shortestPath } from "./pathfinding";
import type { Footprint, WalkGraph } from "./pathfinding";
import { describeCitizenTask, eventToCitizenTask } from "./citizenBehaviors";
import type { CitizenDefinition, CitizenInfo, CitizenTask } from "./citizenBehaviors";
import type { CityEvent } from "./events";
import type { CityBuilding } from "./useCityLayout";

export type CitizenState = {
  definition: CitizenDefinition;
  x: number;
  z: number;
  yaw: number;
  phase: number;
  speed: number;
  route: string[];
  waypoint: number;
  destination: string;
  task: CitizenTask | null;
  pending: CitizenTask[];
  wait: number;
  happyUntil: number;
  waveUntil: number;
  reactUntil: number;
  moving: boolean;
  state: "walking" | "chatting" | "sitting" | "working" | "resting";
  random: () => number;
};
export type CitizenBug = { moduleId: string; x: number; z: number; resolved: boolean };
export type CitizenWorld = {
  graph: WalkGraph;
  citizens: CitizenState[];
  bugs: Map<string, CitizenBug>;
  seenHotspots: Set<string>;
  seenEvents: Set<string>;
  time: number;
  cheerUntil: number;
};
export type CitizenArrival = {
  moduleId: string;
  memberLogin: string | null;
  task: CitizenTask["kind"];
};

function newCitizen(definition: CitizenDefinition, graph: WalkGraph, index: number): CitizenState {
  const random = loginRandom(definition.id);
  const nodes = Object.values(graph.nodes).filter(
    (node) => node.kind === "street" && (graph.edges[node.id]?.length ?? 0),
  );
  const start = nodes[Math.floor(random() * nodes.length)];
  return {
    definition,
    x: start?.x ?? 0,
    z: start?.z ?? 0,
    yaw: random() * Math.PI * 2,
    phase: random() * 6,
    speed: 0.55 + random() * 0.45,
    route: [],
    waypoint: 0,
    destination: graph.plaza ?? start?.id ?? "",
    task: null,
    pending: [],
    wait: index * 0.07,
    happyUntil: 0,
    waveUntil: 0,
    reactUntil: 0,
    moving: false,
    state: "resting",
    random,
  };
}
export function routeCitizen(
  world: CitizenWorld,
  citizen: CitizenState,
  destination: string,
  task: CitizenTask | null = null,
) {
  const start = nearestWaypoint(world.graph, citizen);
  if (!start || !world.graph.nodes[destination]) return false;
  const route = shortestPath(world.graph, start, destination);
  if (!route.length) return false;
  citizen.route = route;
  citizen.waypoint = 0;
  citizen.destination = destination;
  citizen.task = task;
  citizen.state = "walking";
  citizen.wait = 0;
  return true;
}
function assignTask(world: CitizenWorld, citizen: CitizenState, task: CitizenTask) {
  const door = world.graph.doors[task.moduleId];
  if (!door) return;
  if (citizen.task) {
    if (!citizen.pending.some((item) => item.eventId === task.eventId))
      citizen.pending = [...citizen.pending, task]
        .sort((a, b) => Number(b.kind === "fix") - Number(a.kind === "fix"))
        .slice(0, 3);
  } else routeCitizen(world, citizen, door, task);
}
export function citizenInfo(citizen: CitizenState, buildings: CityBuilding[]): CitizenInfo {
  const moduleId = citizen.task?.moduleId;
  const moduleName = buildings.find((building) => building.id === moduleId)?.name;
  const destinationNode = citizen.destination;
  const ambientModule = buildings.find(
    (building) => `door:${building.id}` === destinationNode,
  )?.name;
  const destination =
    moduleName ??
    ambientModule ??
    (destinationNode.startsWith("bench:") ? "a park bench" : "the plaza");
  return {
    ...citizen.definition,
    destination,
    activity:
      citizen.state === "sitting"
        ? "Taking a break on a bench"
        : citizen.state === "chatting"
          ? "Pausing to chat with a neighbor"
          : citizen.state === "working"
            ? "Helping the neighborhood · demo story"
            : describeCitizenTask(citizen.task, destination),
  };
}

/** One mutable simulation for the crowd. React only reconciles topology, inputs
 * and selections; the single frame loop in Citizens advances all movement. */
export function useCitizenSim(
  buildings: CityBuilding[],
  definitions: CitizenDefinition[],
  events: CityEvent[],
  celebrationKey: string | null,
) {
  const footprintKey = JSON.stringify(
    buildings.map(({ id, x, z, width, depth }) => ({ id, x, z, width, depth })),
  );
  // This round trip is from our own typed geometry, never from external input.
  const graph = useMemo(
    () => buildWalkGraph(JSON.parse(footprintKey) as Footprint[]),
    [footprintKey],
  );
  const world = useRef<CitizenWorld>({
    graph,
    citizens: [],
    bugs: new Map(),
    seenHotspots: new Set(),
    seenEvents: new Set(),
    time: 0,
    cheerUntil: 0,
  });
  useEffect(() => {
    const state = world.current;
    const changed = state.graph !== graph;
    const previous = new Map(state.citizens.map((citizen) => [citizen.definition.id, citizen]));
    state.graph = graph;
    state.citizens = definitions.map((definition, index) => {
      const existing = changed ? undefined : previous.get(definition.id);
      if (existing) {
        existing.definition = definition;
        return existing;
      }
      return newCitizen(definition, graph, index);
    });
    if (changed) {
      state.bugs.clear();
      state.seenHotspots.clear();
    }
  }, [definitions, graph]);
  useEffect(() => {
    const state = world.current;
    for (const event of [...events].reverse()) {
      if (state.seenEvents.has(event.id)) continue;
      const citizen = state.citizens.find(
        (person) => person.definition.memberLogin === event.memberLogin,
      );
      if (!citizen) continue;
      state.seenEvents.add(event.id);
      const task = eventToCitizenTask(event);
      if (task) assignTask(state, citizen, task);
      else {
        citizen.happyUntil = state.time + 1.5;
        citizen.waveUntil = state.time + 1.5;
      }
    }
    while (state.seenEvents.size > 128) {
      const first = state.seenEvents.values().next().value;
      if (first) state.seenEvents.delete(first);
    }
  }, [events, definitions]);
  useEffect(() => {
    const state = world.current;
    const hotspots = buildings.filter((building) => building.hotspot);
    const activeIds = new Set(hotspots.map((building) => building.id));
    for (const id of state.seenHotspots)
      if (!activeIds.has(id)) {
        state.seenHotspots.delete(id);
        state.bugs.delete(id);
      }
    for (const building of hotspots) {
      if (
        state.seenHotspots.has(building.id) ||
        [...state.bugs.values()].filter((bug) => !bug.resolved).length >= 4
      )
        continue;
      const door = state.graph.nodes[state.graph.doors[building.id] ?? ""];
      if (!door) continue;
      state.seenHotspots.add(building.id);
      state.bugs.set(building.id, { moduleId: building.id, x: door.x, z: door.z, resolved: false });
      for (const citizen of state.citizens)
        if (Math.hypot(citizen.x - door.x, citizen.z - door.z) < 2) {
          citizen.reactUntil = state.time + 1.2;
          citizen.yaw = Math.atan2(door.x - citizen.x, door.z - citizen.z);
        }
      const workers = state.citizens.filter((citizen) => citizen.definition.kind === "team");
      const worker = workers.sort(
        (a, b) =>
          a.pending.length +
            Number(Boolean(a.task)) -
            (b.pending.length + Number(Boolean(b.task))) ||
          Math.hypot(a.x - door.x, a.z - door.z) - Math.hypot(b.x - door.x, b.z - door.z),
      )[0];
      if (worker)
        assignTask(state, worker, {
          kind: "fix",
          moduleId: building.id,
          eventId: `hotspot:${building.id}`,
        });
    }
  }, [buildings, definitions]);
  useEffect(() => {
    if (celebrationKey) world.current.cheerUntil = world.current.time + 2.6;
  }, [celebrationKey]);
  return { world, graph };
}

export function stepCitizens(
  world: CitizenWorld,
  delta: number,
  reducedMotion: boolean,
  reviewers: number,
  onArrival: (arrival: CitizenArrival) => void,
) {
  const dt = Math.min(Math.max(delta, 0), 0.05);
  world.time += dt;
  const doors = Object.values(world.graph.doors);
  for (const citizen of world.citizens) {
    citizen.moving = false;
    if (reducedMotion) continue; // Still and readable, including manual follow selections.
    if (world.cheerUntil > world.time || citizen.reactUntil > world.time) continue;
    if (citizen.wait > 0) {
      citizen.wait -= dt;
      continue;
    }
    if (!citizen.route.length) {
      const queued = citizen.pending.shift();
      if (queued) {
        assignTask(world, citizen, queued);
        continue;
      }
      const next = citizen.random();
      const destination =
        next < 0.15
          ? world.graph.benches[Math.floor(citizen.random() * world.graph.benches.length)]
          : next < 0.3
            ? world.graph.plaza
            : doors[Math.floor(citizen.random() * doors.length)];
      if (destination) routeCitizen(world, citizen, destination);
      if (
        !citizen.task &&
        citizen.definition.kind !== "team" &&
        citizen.random() < Math.max(0, reviewers - 2) / 12
      ) {
        const moduleId = Object.keys(world.graph.doors).find(
          (id) => world.graph.doors[id] === destination,
        );
        if (moduleId) citizen.task = { kind: "review", moduleId, eventId: "ambient-review-demo" };
      }
      continue;
    }
    const target = world.graph.nodes[citizen.route[citizen.waypoint] ?? ""];
    if (!target) {
      citizen.route = [];
      continue;
    }
    const dx = target.x - citizen.x;
    const dz = target.z - citizen.z;
    const distance = Math.hypot(dx, dz);
    const speed = citizen.speed * (citizen.task ? 1.15 : 1);
    citizen.state = "walking";
    const amount = Math.min(distance, speed * dt);
    if (distance > 1e-5) {
      citizen.x += (dx / distance) * amount;
      citizen.z += (dz / distance) * amount;
      const desiredYaw = Math.atan2(dx, dz);
      const difference = Math.atan2(
        Math.sin(desiredYaw - citizen.yaw),
        Math.cos(desiredYaw - citizen.yaw),
      );
      citizen.yaw += difference * (1 - Math.exp(-dt * 9));
      citizen.phase += amount * 12;
      citizen.moving = true;
    }
    if (distance <= speed * dt + 1e-5) {
      citizen.x = target.x;
      citizen.z = target.z;
      citizen.waypoint++;
      if (citizen.waypoint >= citizen.route.length) {
        citizen.route = [];
        citizen.wait = 1.5 + citizen.random() * 3;
        if (citizen.task) {
          const task = citizen.task;
          citizen.task = null;
          citizen.state = "working";
          citizen.happyUntil = world.time + 1.3;
          if (task.kind === "fix") {
            const bug = world.bugs.get(task.moduleId);
            if (bug) bug.resolved = true;
          }
          onArrival({
            moduleId: task.moduleId,
            memberLogin: citizen.definition.memberLogin,
            task: task.kind,
          });
        } else if (target.kind === "bench") {
          citizen.state = "sitting";
          citizen.wait = 4 + citizen.random() * 4;
        } else {
          const neighbor = world.citizens.find(
            (other) =>
              other !== citizen &&
              !other.task &&
              Math.hypot(other.x - citizen.x, other.z - citizen.z) < 1.3,
          );
          citizen.state = neighbor ? "chatting" : "resting";
          if (neighbor) {
            neighbor.wait = Math.max(neighbor.wait, 2);
            neighbor.state = "chatting";
            citizen.yaw = Math.atan2(neighbor.x - citizen.x, neighbor.z - citizen.z);
          }
          if (citizen.random() < 0.35) citizen.waveUntil = world.time + 1.6;
        }
      }
    }
  }
}
