import { Html } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import type { CityEvent } from "./events";
import type { TeamPoint } from "./teamTypes";
import type { CityBuilding } from "./useCityLayout";
export function SceneEventEffects({
  events,
  points,
  buildings,
  lowDetail,
}: {
  events: CityEvent[];
  points: TeamPoint[];
  buildings: CityBuilding[];
  lowDetail: boolean;
}) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const object = useMemo(() => new THREE.Object3D(), []);
  const tracks = events.slice(0, 4).flatMap((event) => {
    const person = points.find((point) => point.member.login === event.memberLogin);
    const building = buildings.find((item) => item.id === event.moduleId);
    return person && building
      ? [
          {
            event,
            from:
              event.kind === "issue" ? [building.x, building.height, building.z] : person.position,
            to:
              event.kind === "issue" ? person.position : [building.x, building.height, building.z],
          },
        ]
      : [];
  });
  const perTrack = lowDetail ? 2 : 8;
  useFrame(() => {
    if (!mesh.current) return;
    tracks.forEach((track, trackIndex) => {
      for (let i = 0; i < perTrack; i++) {
        const t = Math.min(1, Math.max(0, (Date.now() - track.event.createdAt) / 2200 - i * 0.025));
        object.position.set(
          THREE.MathUtils.lerp(track.from[0] ?? 0, track.to[0] ?? 0, t),
          THREE.MathUtils.lerp(track.from[1] ?? 0, track.to[1] ?? 0, t) + Math.sin(t * Math.PI) * 3,
          THREE.MathUtils.lerp(track.from[2] ?? 0, track.to[2] ?? 0, t),
        );
        object.scale.setScalar(t >= 1 ? 0 : track.event.kind === "issue" ? 0.2 : 0.08);
        object.rotation.set(0, Math.PI / 4, -Math.PI / 3);
        object.updateMatrix();
        mesh.current?.setMatrixAt(trackIndex * perTrack + i, object.matrix);
      }
    });
    mesh.current.instanceMatrix.needsUpdate = true;
  });
  const latest = tracks[0];
  return (
    <>
      <instancedMesh
        ref={mesh}
        args={[undefined, undefined, tracks.length * perTrack]}
        raycast={() => null}
      >
        <coneGeometry args={[1, 2, 3]} />
        <meshBasicMaterial color="#fbbf24" />
      </instancedMesh>
      {latest && (
        <Html
          position={[latest.to[0] ?? 0, (latest.to[1] ?? 0) + 1, latest.to[2] ?? 0]}
          center
          style={{ pointerEvents: "none" }}
        >
          <span className="block max-w-48 rounded-md bg-slate-950 px-3 py-2 text-xs text-white">
            {latest.event.message}
          </span>
        </Html>
      )}
    </>
  );
}
