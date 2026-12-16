import { useFrame } from "@react-three/fiber";
import type { ThreeEvent } from "@react-three/fiber";
import { useCursor } from "@react-three/drei";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";

import type { CityBuilding } from "./useCityLayout";

type BuildingInstancesProps = {
  buildings: CityBuilding[];
  hoveredId: string | null;
  lowDetail: boolean;
  reducedMotion: boolean;
  activeModuleIds: string[] | null;
  selectedId: string | null;
  eventModuleIds: Set<string>;
  onHover: (building: CityBuilding | null, event?: ThreeEvent<PointerEvent>) => void;
  onSelect: (building: CityBuilding) => void;
};

const matrix = new THREE.Matrix4();
const quaternion = new THREE.Quaternion();
const glowColor = new THREE.Color("#fb7185");
const highlightColor = new THREE.Color("#ffffff");
const position = new THREE.Vector3();
const size = new THREE.Vector3();
const frameColor = new THREE.Color();

function setMatrix(
  mesh: THREE.InstancedMesh,
  index: number,
  building: CityBuilding,
  height: number,
  scale = 1,
) {
  matrix.compose(
    position.set(building.x, height / 2, building.z),
    quaternion,
    size.set(building.width * scale, height, building.depth * scale),
  );
  mesh.setMatrixAt(index, matrix);
}

export function BuildingInstances({
  buildings,
  hoveredId,
  lowDetail,
  reducedMotion,
  activeModuleIds,
  selectedId,
  eventModuleIds,
  onHover,
  onSelect,
}: BuildingInstancesProps) {
  useCursor(Boolean(hoveredId));
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const glowRef = useRef<THREE.InstancedMesh>(null);
  const heightsRef = useRef<number[]>([]);
  const elapsedRef = useRef(0);
  const colorRef = useRef<THREE.Color[]>([]);
  const targetColors = useMemo(
    () => buildings.map((building) => new THREE.Color(building.color)),
    [buildings],
  );
  const hotspots = useMemo(
    () =>
      buildings.flatMap((building, index) =>
        building.hotspot ? [{ ...building, buildingIndex: index }] : [],
      ),
    [buildings],
  );
  const activeIds = useMemo(
    () => (activeModuleIds ? new Set(activeModuleIds) : null),
    [activeModuleIds],
  );
  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    heightsRef.current = buildings.map((_, index) => heightsRef.current[index] ?? 0);
    colorRef.current = buildings.map(
      (_, index) => colorRef.current[index] ?? new THREE.Color(0x172033),
    );
    buildings.forEach((building, index) => {
      setMatrix(mesh, index, building, 0.01);
      mesh.setColorAt(index, colorRef.current[index] ?? new THREE.Color(0x172033));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    // Raycasting must cover the final towers, not only their collapsed intro boxes.
    mesh.boundingSphere = new THREE.Sphere(
      new THREE.Vector3(),
      Math.max(
        10,
        ...buildings.map((building) =>
          Math.hypot(
            Math.abs(building.x) + building.width,
            building.height * 1.2,
            Math.abs(building.z) + building.depth,
          ),
        ),
      ),
    );
  }, [buildings]);

  useLayoutEffect(() => {
    const mesh = glowRef.current;
    if (!mesh) return;
    hotspots.forEach((building, index) => {
      setMatrix(mesh, index, building, 0.1, 1.08);
      mesh.setColorAt(index, glowColor);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [hotspots]);

  useFrame((_, delta) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    elapsedRef.current += delta;
    const transition = reducedMotion ? 1 : 1 - Math.exp(-delta * 6);
    buildings.forEach((building, index) => {
      const delay = index * 0.012;
      const intro = reducedMotion
        ? 1
        : THREE.MathUtils.clamp((elapsedRef.current - delay) * 1.8, 0, 1);
      const easedIntro = 1 - (1 - intro) ** 3;
      const targetHeight = building.height * easedIntro;
      heightsRef.current[index] = THREE.MathUtils.lerp(
        heightsRef.current[index] ?? 0,
        targetHeight,
        transition,
      );
      const pulse =
        !reducedMotion && eventModuleIds.has(building.id)
          ? 1 + Math.sin(elapsedRef.current * 9) * 0.06
          : 1;
      setMatrix(mesh, index, building, Math.max(0.01, heightsRef.current[index]) * pulse);
      const currentColor = colorRef.current[index] ?? new THREE.Color(building.color);
      const targetColor = targetColors[index];
      if (targetColor) {
        frameColor.copy(targetColor);
        if (activeIds && !activeIds.has(building.id)) frameColor.multiplyScalar(0.38);
        if (activeIds?.has(building.id)) frameColor.lerp(highlightColor, 0.2);
        if (building.id === hoveredId || building.id === selectedId)
          frameColor.lerp(highlightColor, 0.45);
        currentColor.lerp(frameColor, transition);
      }
      mesh.setColorAt(index, currentColor);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;

    const glow = glowRef.current;
    if (!glow || lowDetail) return;
    const pulse = reducedMotion ? 1 : 1 + Math.sin(elapsedRef.current * 2.4) * 0.035;
    hotspots.forEach((building, index) => {
      setMatrix(
        glow,
        index,
        building,
        Math.max(0.01, (heightsRef.current[building.buildingIndex] ?? 0) + 0.2),
        pulse * 1.08,
      );
    });
    glow.instanceMatrix.needsUpdate = true;
  });

  return (
    <>
      <instancedMesh
        ref={meshRef}
        args={[undefined, undefined, buildings.length]}
        castShadow={!lowDetail}
        receiveShadow={!lowDetail}
        onPointerMove={(event) => {
          event.stopPropagation();
          const building = event.instanceId === undefined ? undefined : buildings[event.instanceId];
          if (building) onHover(building, event);
        }}
        onPointerOut={() => onHover(null)}
        onClick={(event) => {
          if (event.delta > 4) return;
          event.stopPropagation();
          const building = event.instanceId === undefined ? undefined : buildings[event.instanceId];
          if (building) onSelect(building);
        }}
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial roughness={0.72} metalness={0.12} />
      </instancedMesh>
      {!lowDetail && hotspots.length > 0 && (
        <instancedMesh
          ref={glowRef}
          args={[undefined, undefined, hotspots.length]}
          raycast={() => null}
        >
          <boxGeometry args={[1, 1, 1]} />
          <meshStandardMaterial
            transparent
            opacity={0.16}
            emissive="#fb7185"
            emissiveIntensity={1.8}
            color="#fb7185"
            depthWrite={false}
          />
        </instancedMesh>
      )}
      {hoveredId && (
        <pointLight position={[0, 4, 0]} intensity={0.5} distance={8} color="#93c5fd" />
      )}
    </>
  );
}
