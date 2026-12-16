import { useEffect, useMemo } from "react";
import type { MutableRefObject } from "react";
import * as THREE from "three";
import { MAX_CITIZENS } from "./citizenBehaviors";
export const CITIZEN_PARTS = [
  "body",
  "head",
  "leftArm",
  "rightArm",
  "leftLeg",
  "rightLeg",
  "hat",
  "pack",
  "parcel",
  "eyes",
  "badge",
  "bubble",
  "speechDots",
  "pick",
  "bug",
  "bugLegs",
  "confetti",
] as const;
export type CitizenPart = (typeof CITIZEN_PARTS)[number];
export type CitizenMeshes = Partial<Record<CitizenPart, THREE.InstancedMesh>>;
export function CitizenMesh({
  meshes,
  lowDetail,
  onPick,
  onHover,
}: {
  meshes: MutableRefObject<CitizenMeshes>;
  lowDetail: boolean;
  onPick: (index: number) => void;
  onHover: (index: number | null) => void;
}) {
  const resources = useMemo(
    () => ({
      box: new THREE.BoxGeometry(1, 1, 1),
      sphere: new THREE.SphereGeometry(1, 8, 6),
      capsule: new THREE.CapsuleGeometry(0.5, 0.5, 2, 6),
      standard: new THREE.MeshStandardMaterial({ roughness: 0.85 }),
      basic: new THREE.MeshBasicMaterial(),
      invisible: new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
        colorWrite: false,
      }),
    }),
    [],
  );
  useEffect(
    () => () => {
      Object.values(resources).forEach((resource) => resource.dispose());
    },
    [resources],
  );
  return (
    <group dispose={null}>
      {CITIZEN_PARTS.map((part) => {
        const count =
          part === "confetti"
            ? 128
            : part === "bug"
              ? 4
              : part === "bugLegs"
                ? 24
                : part === "eyes"
                  ? MAX_CITIZENS * 2
                  : part === "speechDots"
                    ? MAX_CITIZENS * 3
                    : MAX_CITIZENS;
        const geometry = ["head", "bug", "bubble", "badge", "speechDots"].includes(part)
          ? resources.sphere
          : part === "body"
            ? resources.capsule
            : resources.box;
        return (
          <instancedMesh
            key={part}
            ref={(mesh) => {
              if (mesh) {
                meshes.current[part] = mesh;
                if (part === "pick")
                  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 200);
              } else delete meshes.current[part];
            }}
            args={[
              geometry,
              part === "pick"
                ? resources.invisible
                : ["eyes", "confetti", "speechDots", "bubble", "badge"].includes(part)
                  ? resources.basic
                  : resources.standard,
              count,
            ]}
            frustumCulled={false}
            castShadow={!lowDetail && part === "body"}
            raycast={part === "pick" ? THREE.InstancedMesh.prototype.raycast : () => null}
            onPointerDown={(event) => {
              if (part === "pick") {
                event.stopPropagation();
                event.nativeEvent.stopImmediatePropagation();
              }
            }}
            onClick={(event) => {
              if (part !== "pick") return;
              if (event.delta > 4) return;
              event.stopPropagation();
              if (event.instanceId !== undefined) onPick(event.instanceId);
            }}
            onPointerMove={(event) => {
              if (part !== "pick") return;
              event.stopPropagation();
              onHover(event.instanceId ?? null);
            }}
            onPointerOut={() => {
              if (part === "pick") onHover(null);
            }}
          />
        );
      })}
    </group>
  );
}
