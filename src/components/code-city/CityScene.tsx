import { OrbitControls, PerspectiveCamera } from "@react-three/drei";
import { Canvas, useFrame } from "@react-three/fiber";
import type { ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";

import { BuildingInstances } from "./BuildingInstances";
import type { CityBuilding } from "./useCityLayout";
import { TeamGalaxy } from "./TeamGalaxy";
import { MemberAvatar } from "./MemberAvatar";
import { CollabLinks } from "./CollabLinks";
import { BadgeBurst } from "./BadgeBurst";
import { useTeamLayout } from "./useTeamLayout";
import { SceneEventEffects } from "./SceneEventEffects";
import type { CityEvent } from "./events";
import type {
  CameraCommand,
  MemberActivity,
  TeamCelebration,
  TeamMode,
  TeamPoint,
} from "./teamTypes";

type CitySceneProps = {
  buildings: CityBuilding[];
  hoveredId: string | null;
  lowDetail: boolean;
  reducedMotion: boolean;
  resetKey: number;
  selectedId: string | null;
  onHover: (building: CityBuilding | null, event?: ThreeEvent<PointerEvent>) => void;
  onSelect: (building: CityBuilding) => void;
  members: MemberActivity[];
  mode: TeamMode;
  weekIndex: number;
  selectedLogin: string | null;
  isPlaying: boolean;
  celebration: TeamCelebration | null;
  onMemberSelect: (login: string) => void;
  cameraCommand: CameraCommand;
  flowSpeed: number;
  sceneEvents: CityEvent[];
};

function SceneRig({
  resetKey,
  selectedId,
  buildings,
  reducedMotion,
  focus,
  mode,
  cameraCommand,
}: Pick<
  CitySceneProps,
  "resetKey" | "selectedId" | "buildings" | "reducedMotion" | "mode" | "cameraCommand"
> & {
  focus: TeamPoint | undefined;
}) {
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const targetRef = useRef<THREE.Vector3 | null>(null);
  const [interacting, setInteracting] = useState(false);
  const focusLogin = focus?.member.login;
  const [focusX, focusY, focusZ] = focus?.position ?? [0, 2, 0];
  const selectedBuilding = buildings.find((candidate) => candidate.id === selectedId);
  const selectedX = selectedBuilding?.x;
  const selectedZ = selectedBuilding?.z;

  useEffect(() => {
    targetRef.current =
      selectedX !== undefined && selectedZ !== undefined
        ? new THREE.Vector3(selectedX, 2, selectedZ)
        : focusLogin
          ? new THREE.Vector3(focusX, focusY, focusZ)
          : new THREE.Vector3(mode === "split" ? 10 : 0, 2, 0);
  }, [selectedId, selectedX, selectedZ, focusLogin, focusX, focusY, focusZ, mode]);

  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls || cameraCommand.id === 0) return;
    targetRef.current = null;
    if (cameraCommand.action === "celebrate") {
      setInteracting(false);
      controls.object.position.sub(controls.target).multiplyScalar(0.88).add(controls.target);
      controls.update();
      return;
    }
    setInteracting(true);
    const offset = controls.object.position.clone().sub(controls.target);
    if (cameraCommand.action === "zoomIn" || cameraCommand.action === "zoomOut")
      offset.setLength(
        THREE.MathUtils.clamp(
          offset.length() * (cameraCommand.action === "zoomIn" ? 0.78 : 1.28),
          4,
          90,
        ),
      );
    else
      offset.applyAxisAngle(
        new THREE.Vector3(0, 1, 0),
        cameraCommand.action === "left" ? -Math.PI / 8 : Math.PI / 8,
      );
    controls.object.position.copy(controls.target).add(offset);
    controls.update();
  }, [cameraCommand]);

  useEffect(() => {
    if (!controlsRef.current) return;
    controlsRef.current.reset();
    targetRef.current = new THREE.Vector3(mode === "split" ? 10 : 0, 2, 0);
    setInteracting(false);
    // Reset runs only for an explicit reset request; mode transitions use the focus effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey]);

  useFrame((_, delta) => {
    const controls = controlsRef.current;
    if (!controls) return;
    const target = targetRef.current;
    if (target) {
      const distance = focus || selectedId ? 9 : mode === "split" ? 30 : 23;
      const desiredPosition = target
        .clone()
        .add(
          mode === "split" && !focus && !selectedId
            ? new THREE.Vector3(0, distance * 0.6, distance * 1.6)
            : new THREE.Vector3(distance, distance * 0.7, distance),
        );
      if (reducedMotion) {
        controls.object.position.copy(desiredPosition);
        controls.target.copy(target);
        controls.update();
        targetRef.current = null;
      } else {
        controls.object.position.lerp(desiredPosition, 1 - Math.exp(-delta * 4));
        controls.target.lerp(target, 1 - Math.exp(-delta * 5));
        controls.update();
        if (
          controls.object.position.distanceTo(desiredPosition) < 0.03 &&
          controls.target.distanceTo(target) < 0.03
        )
          targetRef.current = null;
      }
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      enableDamping={!reducedMotion}
      dampingFactor={0.08}
      autoRotate={!reducedMotion && !interacting}
      autoRotateSpeed={0.28}
      minDistance={4}
      maxDistance={90}
      maxPolarAngle={Math.PI / 2.05}
      onStart={() => {
        setInteracting(true);
        targetRef.current = null;
      }}
    />
  );
}

export default function CityScene({
  buildings,
  hoveredId,
  lowDetail,
  reducedMotion,
  resetKey,
  selectedId,
  onHover,
  onSelect,
  members,
  mode,
  weekIndex,
  selectedLogin,
  onMemberSelect,
  isPlaying,
  celebration,
  cameraCommand,
  flowSpeed,
  sceneEvents,
}: CitySceneProps) {
  const eventModuleIds = useMemo(
    () => new Set(sceneEvents.map((event) => event.moduleId)),
    [sceneEvents],
  );
  const galaxy = useTeamLayout(members, mode === "split" ? 24 : 0);
  const cityPoints: TeamPoint[] = useMemo(
    () =>
      members.slice(0, 24).flatMap((member) => {
        const homeId = member.weeks[0]?.modulesTouched[0];
        const home = buildings.find((building) => building.id === homeId);
        return home
          ? [
              {
                member,
                position: [home.x + home.width / 2 + 0.55, 0.75, home.z] as [
                  number,
                  number,
                  number,
                ],
              },
            ]
          : [];
      }),
    [members, buildings],
  );
  const focus = (mode === "galaxy" ? galaxy : cityPoints).find(
    (point) => point.member.login === selectedLogin,
  );
  const celebrationPoint = (mode === "galaxy" ? galaxy : cityPoints).find(
    (point) => point.member.login === celebration?.login,
  );
  const selectedMember = members.find((member) => member.login === selectedLogin);
  const touched = selectedMember?.weeks[weekIndex]?.modulesTouched ?? [];
  const beams = cityPoints
    .filter(
      (point) =>
        point.member.login === selectedLogin || ((isPlaying || flowSpeed !== 1) && !selectedLogin),
    )
    .flatMap((point) =>
      buildings
        .filter((building) => point.member.weeks[weekIndex]?.modulesTouched.includes(building.id))
        .map((building) => ({
          from: point.position,
          to: [building.x, building.height, building.z] as [number, number, number],
          color: point.member.color,
        })),
    );
  return (
    <Canvas
      dpr={lowDetail ? [0.7, 1] : [1, 1.6]}
      shadows={lowDetail ? false : "percentage"}
      gl={{ antialias: !lowDetail, powerPreference: "high-performance" }}
      camera={{ position: [14, 11, 14], fov: 42 }}
      onPointerMissed={() => onHover(null)}
    >
      <color attach="background" args={["#090d16"]} />
      <fog attach="fog" args={["#090d16", 50, 120]} />
      <ambientLight intensity={0.55} />
      <directionalLight
        position={[8, 15, 6]}
        intensity={1.4}
        castShadow={!lowDetail}
        shadow-mapSize={[1024, 1024]}
      />
      <PerspectiveCamera makeDefault position={[14, 11, 14]} fov={42} />
      <gridHelper args={[64, 32, "#1f3450", "#122035"]} position={[0, -0.02, 0]} />
      {mode !== "galaxy" && (
        <>
          <BuildingInstances
            buildings={buildings}
            hoveredId={hoveredId}
            lowDetail={lowDetail}
            onHover={onHover}
            onSelect={onSelect}
            reducedMotion={reducedMotion}
            activeModuleIds={selectedLogin ? touched : null}
            selectedId={selectedId}
            eventModuleIds={eventModuleIds}
          />
          {cityPoints.map((point) => (
            <MemberAvatar
              key={point.member.login}
              point={point}
              robot
              selected={point.member.login === selectedLogin}
              reducedMotion={reducedMotion}
              onSelect={onMemberSelect}
              happy={sceneEvents.some(
                (event) => event.kind === "issue" && event.memberLogin === point.member.login,
              )}
            />
          ))}
          {!reducedMotion && (
            <CollabLinks
              links={beams}
              reducedMotion={reducedMotion}
              lowDetail={lowDetail}
              flowSpeed={flowSpeed}
            />
          )}
          {isPlaying && !reducedMotion && (
            <CollabLinks
              links={beams}
              sparks
              replayKey={weekIndex}
              reducedMotion={reducedMotion}
              lowDetail={lowDetail}
              flowSpeed={flowSpeed}
            />
          )}
        </>
      )}
      {mode !== "city" && (
        <TeamGalaxy
          points={galaxy}
          weekIndex={weekIndex}
          selectedLogin={selectedLogin}
          reducedMotion={reducedMotion}
          lowDetail={lowDetail}
          onSelect={onMemberSelect}
        />
      )}
      {celebration && celebrationPoint && !reducedMotion && (
        <BadgeBurst
          burstKey={`${celebration.login}:${celebration.weekIndex}:${celebration.label}`}
          position={celebrationPoint.position}
          lowDetail={lowDetail}
        />
      )}
      {!reducedMotion && sceneEvents.length > 0 && mode !== "galaxy" && (
        <SceneEventEffects
          events={sceneEvents}
          points={cityPoints}
          buildings={buildings}
          lowDetail={lowDetail}
        />
      )}
      <SceneRig
        resetKey={resetKey}
        selectedId={selectedId}
        buildings={buildings}
        reducedMotion={reducedMotion}
        focus={focus}
        mode={mode}
        cameraCommand={cameraCommand}
      />
    </Canvas>
  );
}
