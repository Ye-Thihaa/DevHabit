import { Html, useCursor } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import type { MutableRefObject } from "react";
import * as THREE from "three";
import { CitizenMesh, CITIZEN_PARTS } from "./CitizenMesh";
import type { CitizenMeshes, CitizenPart } from "./CitizenMesh";
import { citizenInfo, stepCitizens, useCitizenSim } from "./useCitizenSim";
import type { CitizenArrival, CitizenState } from "./useCitizenSim";
import type { CitizenDefinition, CitizenInfo } from "./citizenBehaviors";
import type { CityBuilding } from "./useCityLayout";
import type { CityEvent } from "./events";

export function Citizens({
  buildings,
  definitions,
  events,
  celebrationKey,
  lowDetail,
  reducedMotion,
  reviewers,
  followId,
  followTarget,
  onSelect,
  onInfo,
  onArrival,
}: {
  buildings: CityBuilding[];
  definitions: CitizenDefinition[];
  events: CityEvent[];
  celebrationKey: string | null;
  lowDetail: boolean;
  reducedMotion: boolean;
  reviewers: number;
  followId: string | null;
  followTarget: MutableRefObject<THREE.Vector3 | null>;
  onSelect: (info: CitizenInfo) => void;
  onInfo: (info: CitizenInfo) => void;
  onArrival: (arrival: CitizenArrival) => void;
}) {
  const { world, graph } = useCitizenSim(buildings, definitions, events, celebrationKey);
  const meshes = useRef<CitizenMeshes>({});
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [nearIds, setNearIds] = useState<string[]>([]);
  const labelRefs = useRef(new Map<string, THREE.Group>());
  const updateAt = useRef(0);
  const lastInfo = useRef("");
  useCursor(Boolean(hoveredId));
  useEffect(() => {
    lastInfo.current = "";
  }, [followId]);
  const scratch = useMemo(
    () => ({
      object: new THREE.Object3D(),
      zero: new THREE.Matrix4().makeScale(0, 0, 0),
      color: new THREE.Color(),
      follow: new THREE.Vector3(),
    }),
    [],
  );
  const roads = useMemo(() => {
    const positions: number[] = [];
    Object.entries(graph.edges).forEach(([id, next]) =>
      next
        .filter((other) => id < other)
        .forEach((other) => {
          const a = graph.nodes[id];
          const b = graph.nodes[other];
          if (a && b) positions.push(a.x, 0.015, a.z, b.x, 0.015, b.z);
        }),
    );
    return new Float32Array(positions);
  }, [graph]);
  useEffect(
    () => () => {
      followTarget.current = null;
    },
    [followTarget],
  );

  useFrame(({ camera }, delta) => {
    const state = world.current;
    stepCitizens(state, delta, reducedMotion, reviewers, onArrival);
    CITIZEN_PARTS.forEach((part) => {
      const mesh = meshes.current[part];
      if (mesh && !["bug", "bugLegs", "confetti"].includes(part))
        mesh.count = state.citizens.length * (part === "eyes" ? 2 : part === "speechDots" ? 3 : 1);
    });
    const time = state.time;
    const setPart = (
      part: CitizenPart,
      index: number,
      citizen: CitizenState,
      lx: number,
      y: number,
      lz: number,
      sx: number,
      sy: number,
      sz: number,
      color: string,
      pitch = 0,
      roll = 0,
    ) => {
      const mesh = meshes.current[part];
      if (!mesh) return;
      const object = scratch.object;
      const yaw = citizen.yaw;
      object.position.set(
        citizen.x + Math.cos(yaw) * lx + Math.sin(yaw) * lz,
        y,
        citizen.z - Math.sin(yaw) * lx + Math.cos(yaw) * lz,
      );
      object.rotation.order = "YXZ";
      object.rotation.set(pitch, yaw, roll);
      object.scale.set(sx, sy, sz);
      object.updateMatrix();
      mesh.setMatrixAt(index, object.matrix);
      mesh.setColorAt(index, scratch.color.set(color));
    };
    const cheer = !reducedMotion && state.cheerUntil > time;
    state.citizens.forEach((citizen, i) => {
      const definition = citizen.definition;
      const distanceSquared =
        (citizen.x - camera.position.x) ** 2 +
        camera.position.y ** 2 +
        (citizen.z - camera.position.z) ** 2;
      const visible = distanceSquared < 10000;
      const animate = !reducedMotion && !lowDetail && distanceSquared < 900;
      const sitting = citizen.state === "sitting";
      const swing = animate && citizen.moving ? Math.sin(citizen.phase) * 0.55 : 0;
      const wave =
        !reducedMotion &&
        (hoveredId === definition.id ||
          followId === definition.id ||
          citizen.waveUntil > time ||
          citizen.reactUntil > time ||
          cheer);
      const hop =
        !reducedMotion && (cheer || citizen.happyUntil > time)
          ? Math.abs(Math.sin(time * 8 + i)) * 0.28
          : 0;
      const bob =
        animate && citizen.moving
          ? Math.sin(citizen.phase * 2) * 0.022
          : !reducedMotion
            ? Math.sin(time * 1.6 + i) * 0.008
            : 0;
      const y = (sitting ? 0.33 : 0.43) + hop + bob;
      const scale = visible ? 1 : 0;
      const jitter = animate && citizen.moving ? Math.sin(citizen.phase * 0.45 + i) * 0.012 : 0;
      setPart(
        "body",
        i,
        citizen,
        jitter,
        y,
        0,
        0.22 * scale,
        0.28 * scale,
        0.2 * scale,
        definition.color,
      );
      setPart(
        "head",
        i,
        citizen,
        0,
        y + 0.28,
        0,
        0.135 * scale,
        0.14 * scale,
        0.135 * scale,
        i % 3 === 0 ? "#ae785c" : "#ecc8a5",
      );
      setPart(
        "leftArm",
        i,
        citizen,
        -0.17,
        y,
        0,
        0.075 * scale,
        0.25 * scale,
        0.08 * scale,
        definition.color,
        -swing,
        wave ? -2.2 + Math.sin(time * 9) * 0.25 : -0.12,
      );
      setPart(
        "rightArm",
        i,
        citizen,
        0.17,
        y,
        0,
        0.075 * scale,
        0.25 * scale,
        0.08 * scale,
        definition.color,
        swing,
        cheer ? 2.2 : 0.12,
      );
      setPart(
        "leftLeg",
        i,
        citizen,
        -0.07,
        sitting ? 0.2 : 0.17 + hop,
        sitting ? 0.1 : 0,
        0.08 * scale,
        0.27 * scale,
        0.09 * scale,
        "#334155",
        sitting ? -Math.PI / 2 : swing,
      );
      setPart(
        "rightLeg",
        i,
        citizen,
        0.07,
        sitting ? 0.2 : 0.17 + hop,
        sitting ? 0.1 : 0,
        0.08 * scale,
        0.27 * scale,
        0.09 * scale,
        "#334155",
        sitting ? -Math.PI / 2 : -swing,
      );
      const hatScale = definition.hat ? scale : 0;
      setPart(
        "hat",
        i,
        citizen,
        0,
        y + 0.43,
        0,
        0.28 * hatScale,
        0.09 * hatScale,
        0.26 * hatScale,
        definition.color,
      );
      setPart(
        "pack",
        i,
        citizen,
        0,
        y,
        -0.14,
        0.16 * scale,
        0.21 * scale,
        definition.backpack ? 0.12 * scale : 0,
        "#e2e8f0",
      );
      const carrying = citizen.task?.kind === "deliver" || citizen.task?.kind === "fix";
      setPart(
        "parcel",
        i,
        citizen,
        0,
        y - 0.01,
        0.22,
        carrying ? 0.18 * scale : 0,
        0.18 * scale,
        0.18 * scale,
        "#dca96b",
      );
      const blink = !reducedMotion && Math.sin(time * 0.7 + i) > 0.995 ? 0.1 : 1;
      for (let eye = 0; eye < 2; eye++)
        setPart(
          "eyes",
          i * 2 + eye,
          citizen,
          eye ? 0.045 : -0.045,
          y + 0.3,
          0.122,
          0.025 * scale,
          0.035 * blink * scale,
          0.02 * scale,
          "#0f172a",
        );
      setPart(
        "badge",
        i,
        citizen,
        0.04,
        y + 0.04,
        0.105,
        definition.memberLogin ? 0.037 * scale : 0,
        0.037 * scale,
        0.012 * scale,
        "#f8fafc",
      );
      const chatting = citizen.state === "chatting" && !lowDetail;
      setPart("bubble", i, citizen, 0, 1.05 + hop, 0, chatting ? 0.16 : 0, 0.09, 0.04, "#f8fafc");
      for (let dot = 0; dot < 3; dot++)
        setPart(
          "speechDots",
          i * 3 + dot,
          citizen,
          (dot - 1) * 0.055,
          1.05 + hop,
          0.045,
          chatting ? 0.015 : 0,
          0.015,
          0.01,
          "#0f172a",
        );
      const pickSize = Math.min(1.5, Math.max(0.48, Math.sqrt(distanceSquared) * 0.035));
      setPart("pick", i, citizen, 0, 0.48 + hop, 0, pickSize, 1.05, pickSize, "#ffffff");
      const label = labelRefs.current.get(definition.id);
      if (label) label.position.set(citizen.x, 1.12 + hop, citizen.z);
    });
    // Reset inactive pool slots when detail/count settings shrink the crowd.
    CITIZEN_PARTS.forEach((part) => {
      const mesh = meshes.current[part];
      if (!mesh || ["bug", "bugLegs", "confetti"].includes(part)) return;
      const active = state.citizens.length * (part === "eyes" ? 2 : part === "speechDots" ? 3 : 1);
      for (let index = active; index < mesh.count; index++) mesh.setMatrixAt(index, scratch.zero);
    });
    const activeBugs = [...state.bugs.values()].filter((bug) => !bug.resolved).slice(0, 4);
    for (let i = 0; i < 4; i++) {
      const bug = activeBugs[i];
      const mesh = meshes.current.bug;
      if (bug && mesh) {
        scratch.object.position.set(bug.x, 0.12, bug.z);
        scratch.object.rotation.set(0, 0, 0);
        scratch.object.scale.set(0.13, 0.1, 0.14);
        scratch.object.updateMatrix();
        mesh.setMatrixAt(i, scratch.object.matrix);
        mesh.setColorAt(i, scratch.color.set("#fb7185"));
      } else mesh?.setMatrixAt(i, scratch.zero);
      for (let leg = 0; leg < 6; leg++) {
        const legs = meshes.current.bugLegs;
        if (bug && legs) {
          scratch.object.position.set(
            bug.x + (leg % 2 ? 0.15 : -0.15),
            0.06,
            bug.z + (Math.floor(leg / 2) - 1) * 0.09,
          );
          scratch.object.scale.set(0.14, 0.025, 0.025);
          scratch.object.rotation.set(0, leg % 2 ? 0.4 : -0.4, 0);
          scratch.object.updateMatrix();
          legs.setMatrixAt(i * 6 + leg, scratch.object.matrix);
          legs.setColorAt(i * 6 + leg, scratch.color.set("#fda4af"));
        } else legs?.setMatrixAt(i * 6 + leg, scratch.zero);
      }
    }
    const confetti = meshes.current.confetti;
    const particleCount = lowDetail ? 32 : 128;
    for (let i = 0; i < 128; i++) {
      const citizen = state.citizens[i % Math.max(1, state.citizens.length)];
      if (cheer && i < particleCount && citizen && confetti) {
        const age = 2.6 - (state.cheerUntil - time);
        const angle = i * 2.4;
        scratch.object.position.set(
          citizen.x + Math.cos(angle) * age * 0.4,
          0.7 + age * (1.6 + (i % 3) * 0.2) - age * age * 0.7,
          citizen.z + Math.sin(angle) * age * 0.4,
        );
        scratch.object.rotation.set(age * 4, angle, age);
        scratch.object.scale.setScalar(0.035);
        scratch.object.updateMatrix();
        confetti.setMatrixAt(i, scratch.object.matrix);
        confetti.setColorAt(i, scratch.color.set(citizen.definition.color));
      } else confetti?.setMatrixAt(i, scratch.zero);
    }
    CITIZEN_PARTS.forEach((part) => {
      const mesh = meshes.current[part];
      if (mesh) {
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
    });
    const followed = state.citizens.find((citizen) => citizen.definition.id === followId);
    if (followed) {
      scratch.follow.set(followed.x, 0.7, followed.z);
      followTarget.current = scratch.follow;
    } else followTarget.current = null;
    if (time > updateAt.current) {
      updateAt.current = time + 0.5;
      const near = lowDetail
        ? []
        : state.citizens
            .filter(
              (citizen) =>
                citizen.definition.memberLogin &&
                (citizen.x - camera.position.x) ** 2 +
                  camera.position.y ** 2 +
                  (citizen.z - camera.position.z) ** 2 <
                  100,
            )
            .slice(0, 3)
            .map((citizen) => citizen.definition.id);
      setNearIds((current) => (current.join("|") === near.join("|") ? current : near));
      if (followed) {
        const info = citizenInfo(followed, buildings);
        const key = JSON.stringify(info);
        if (key !== lastInfo.current) {
          lastInfo.current = key;
          onInfo(info);
        }
      }
    }
  });
  const tagIds = lowDetail
    ? []
    : [
        ...new Set([followId, hoveredId, ...nearIds].filter((id): id is string => Boolean(id))),
      ].slice(0, 4);
  const plaza = graph.plaza ? graph.nodes[graph.plaza] : undefined;
  return (
    <>
      <lineSegments raycast={() => null}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[roads, 3]} />
        </bufferGeometry>
        <lineBasicMaterial color="#47617c" transparent opacity={0.65} />
      </lineSegments>
      {plaza && (
        <mesh
          position={[plaza.x, 0.025, plaza.z]}
          rotation={[-Math.PI / 2, 0, 0]}
          raycast={() => null}
        >
          <circleGeometry args={[0.3, 20]} />
          <meshBasicMaterial color="#536d86" />
        </mesh>
      )}
      {graph.benches.map((id) => {
        const node = graph.nodes[id];
        return node ? (
          <group key={id} position={[node.x, 0, node.z]}>
            <mesh position={[0, 0.23, 0]} raycast={() => null}>
              <boxGeometry args={[0.65, 0.08, 0.3]} />
              <meshStandardMaterial color="#996e44" />
            </mesh>
            {[-0.24, 0.24].map((x) => (
              <mesh key={x} position={[x, 0.11, 0]} raycast={() => null}>
                <boxGeometry args={[0.06, 0.22, 0.22]} />
                <meshStandardMaterial color="#64748b" />
              </mesh>
            ))}
          </group>
        ) : null;
      })}
      <CitizenMesh
        meshes={meshes}
        lowDetail={lowDetail}
        onPick={(index) => {
          const citizen = world.current.citizens[index];
          if (citizen) {
            citizen.waveUntil = world.current.time + 2;
            onSelect(citizenInfo(citizen, buildings));
          }
        }}
        onHover={(index) => {
          const citizen = index === null ? undefined : world.current.citizens[index];
          setHoveredId(citizen?.definition.id ?? null);
          if (citizen) citizen.waveUntil = world.current.time + 1;
        }}
      />
      {tagIds.map((id) => {
        const definition = definitions.find((citizen) => citizen.id === id);
        return definition ? (
          <group
            key={id}
            ref={(group) => {
              if (group) labelRefs.current.set(id, group);
              else labelRefs.current.delete(id);
            }}
          >
            <Html center style={{ pointerEvents: "none" }}>
              <span className="block whitespace-nowrap rounded-md bg-slate-950 px-2 py-1 text-xs text-white">
                {definition.name}
                {definition.kind === "demo" ? " · demo" : ""}
              </span>
            </Html>
          </group>
        ) : null;
      })}
    </>
  );
}
