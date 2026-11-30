import { describe, expect, it } from "vitest";
import {
  createCitizenDefinitions,
  effectiveTownCount,
  eventToCitizenTask,
  sanitizeCitizenName,
} from "./citizenBehaviors";
import type { CityEvent } from "./events";
import { buildWalkGraph, segmentIsWalkable } from "./pathfinding";
import { routeCitizen, stepCitizens } from "./useCitizenSim";
import type { CitizenState, CitizenWorld } from "./useCitizenSim";
const event: CityEvent = {
  id: "event-1",
  kind: "merge",
  memberLogin: "builder",
  memberName: "Builder",
  moduleId: "auth",
  moduleName: "Auth",
  message: "Demo change",
  createdAt: 0,
};
describe("citizen storytelling", () => {
  it("maps deliveries, reviews and fixes without treating an issue as a completed fix", () => {
    expect(eventToCitizenTask(event)).toMatchObject({ kind: "deliver", moduleId: "auth" });
    expect(eventToCitizenTask({ ...event, kind: "review" })?.kind).toBe("review");
    expect(eventToCitizenTask({ ...event, kind: "fix" })?.kind).toBe("fix");
    expect(eventToCitizenTask({ ...event, kind: "issue" })).toBeNull();
  });
  it("bounds the crowd and keeps visitor names as length-limited plain text", () => {
    expect(sanitizeCitizenName(" <Ada>\u0000   Lovelace ")).toBe("Ada Lovelace");
    expect(sanitizeCitizenName("x".repeat(100))).toHaveLength(24);
    expect(effectiveTownCount(28, true, 8, 2)).toBe(8);
    expect(effectiveTownCount(40, false, 8, 2)).toBe(40);
    expect(effectiveTownCount(20, false, 8, 2)).toBeGreaterThan(20);
    const visitors = Array.from({ length: 30 }, (_, i) => ({
      id: `visitor:${i}`,
      name: "Visitor",
      colorIndex: i,
      hat: false,
    }));
    const definitions = createCitizenDefinitions([], visitors, 1000);
    expect(definitions.filter((citizen) => citizen.kind === "visitor")).toHaveLength(10);
    expect(definitions.filter((citizen) => citizen.kind === "town")).toHaveLength(40);
  });
  it("walks to a task's door safely and only clears the demo bug on arrival", () => {
    const footprints = [{ id: "auth", x: 0, z: 0, width: 2, depth: 2 }];
    const graph = buildWalkGraph(footprints);
    const start = graph.nodes["street:0:0"]!;
    const definition = createCitizenDefinitions([], [], 1)[0]!;
    const citizen: CitizenState = {
      definition,
      x: start.x,
      z: start.z,
      yaw: 0,
      phase: 0,
      speed: 1,
      route: [],
      waypoint: 0,
      destination: "",
      task: null,
      pending: [],
      wait: 0,
      happyUntil: 0,
      waveUntil: 0,
      reactUntil: 0,
      moving: false,
      state: "resting",
      random: () => 0.5,
    };
    const world: CitizenWorld = {
      graph,
      citizens: [citizen],
      bugs: new Map([["auth", { moduleId: "auth", x: 0, z: 1.26, resolved: false }]]),
      seenEvents: new Set(),
      seenHotspots: new Set(),
      time: 0,
      cheerUntil: 0,
    };
    const arrivals: string[] = [];
    expect(
      routeCitizen(world, citizen, graph.doors.auth ?? "", {
        kind: "fix",
        moduleId: "auth",
        eventId: "bug",
      }),
    ).toBe(true);
    expect(world.bugs.get("auth")?.resolved).toBe(false);
    for (let frame = 0; frame < 1200; frame++) {
      stepCitizens(world, 1 / 60, false, 2, (arrival) => arrivals.push(arrival.moduleId));
      expect(segmentIsWalkable(citizen, citizen, footprints)).toBe(true);
    }
    expect(arrivals).toEqual(["auth"]);
    expect(world.bugs.get("auth")?.resolved).toBe(true);
  });
  it("keeps citizens still under reduced motion", () => {
    const graph = buildWalkGraph([{ id: "auth", x: 0, z: 0, width: 2, depth: 2 }]);
    const definition = createCitizenDefinitions([], [], 1)[0]!;
    const citizen: CitizenState = {
      definition,
      x: -2,
      z: -2,
      yaw: 0,
      phase: 0,
      speed: 1,
      route: [],
      waypoint: 0,
      destination: "",
      task: null,
      pending: [],
      wait: 0,
      happyUntil: 0,
      waveUntil: 0,
      reactUntil: 0,
      moving: false,
      state: "resting",
      random: () => 0.5,
    };
    const world: CitizenWorld = {
      graph,
      citizens: [citizen],
      bugs: new Map(),
      seenEvents: new Set(),
      seenHotspots: new Set(),
      time: 0,
      cheerUntil: 20,
    };
    stepCitizens(world, 1, true, 2, () => {});
    expect([citizen.x, citizen.z, citizen.phase]).toEqual([-2, -2, 0]);
  });
});
