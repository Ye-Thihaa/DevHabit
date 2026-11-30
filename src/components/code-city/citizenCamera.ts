import type { Footprint } from "./pathfinding";
export type Point3 = { x: number; y: number; z: number };
type CameraObstacle = Footprint & { height: number };
export function citizenSightlineClear(
  from: Point3,
  to: Point3,
  buildings: CameraObstacle[],
): boolean {
  return buildings.every((building) => {
    let enter = 0;
    let exit = 1;
    for (const [origin, delta, min, max] of [
      [
        from.x,
        to.x - from.x,
        building.x - building.width / 2 - 0.04,
        building.x + building.width / 2 + 0.04,
      ],
      [from.y, to.y - from.y, 0, building.height + 0.15],
      [
        from.z,
        to.z - from.z,
        building.z - building.depth / 2 - 0.04,
        building.z + building.depth / 2 + 0.04,
      ],
    ] as const) {
      if (Math.abs(delta) < 1e-8) {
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
export function citizenCameraOffset(
  target: Point3,
  buildings: CameraObstacle[],
  preferred: Point3,
): Point3 {
  for (const offset of [
    preferred,
    { x: 0, y: 5.5, z: 4.5 },
    { x: 4.5, y: 5.5, z: 0 },
    { x: 0, y: 5.5, z: -4.5 },
    { x: -4.5, y: 5.5, z: 0 },
    { x: 0.005, y: 9, z: 0.005 },
  ]) {
    if (
      citizenSightlineClear(
        target,
        { x: target.x + offset.x, y: target.y + offset.y, z: target.z + offset.z },
        buildings,
      )
    )
      return offset;
  }
  return { x: 0.005, y: 12, z: 0.005 };
}
