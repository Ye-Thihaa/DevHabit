import { Canvas, useFrame } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { Citizens } from "../code-city/Citizens";
import { createCitizenDefinitions } from "../code-city/citizenBehaviors";
import { skyline } from "./skyline";
import { skylinePalette } from "./palette";
const definitions = createCitizenDefinitions([], [], 8).map((citizen) => ({
  ...citizen,
  color: skylinePalette.citizen,
}));
const noop = () => {};
function Scene({
  compact,
  entering,
  onReady,
  onSlow,
}: {
  compact: boolean;
  entering: boolean;
  onReady: () => void;
  onSlow: () => void;
}) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const roof = useRef<THREE.InstancedMesh>(null);
  const followTarget = useRef<THREE.Vector3 | null>(null);
  const time = useRef(0),
    zoomTime = useRef(0);
  const sample = useRef({ frames: 0, seconds: 0, done: false });
  const ready = useRef(false);
  const buildings = useMemo(
    () => (compact ? skyline.filter((_, i) => i % 2 === 0) : skyline),
    [compact],
  );
  const scratch = useMemo(
    () => ({ object: new THREE.Object3D(), color: new THREE.Color(), camera: new THREE.Vector3() }),
    [],
  );
  useLayoutEffect(() => {
    if (!mesh.current) return;
    buildings.forEach((building, i) =>
      mesh.current!.setColorAt(i, scratch.color.set(building.color)),
    );
    if (mesh.current.instanceColor) mesh.current.instanceColor.needsUpdate = true;
  }, [buildings, scratch]);
  useFrame(({ camera, pointer }, delta) => {
    time.current += Math.min(delta, 0.05);
    if (!ready.current) {
      ready.current = true;
      onReady();
    }
    buildings.forEach((building, i) => {
      const progress = THREE.MathUtils.clamp((time.current - i * 0.025) / 1.25, 0, 1);
      const height = Math.max(0.01, building.height * (1 - (1 - progress) ** 3));
      scratch.object.position.set(building.x, height / 2, building.z);
      scratch.object.scale.set(building.width, height, building.depth);
      scratch.object.updateMatrix();
      mesh.current?.setMatrixAt(i, scratch.object.matrix);
      scratch.object.position.y = height + 0.06;
      scratch.object.scale.set(building.width * 0.85, 0.12, building.depth * 0.85);
      scratch.object.updateMatrix();
      roof.current?.setMatrixAt(i, scratch.object.matrix);
    });
    if (mesh.current) mesh.current.instanceMatrix.needsUpdate = true;
    if (roof.current) roof.current.instanceMatrix.needsUpdate = true;
    if (entering) zoomTime.current = Math.min(0.8, zoomTime.current + delta);
    const zoom = 1 - (1 - zoomTime.current / 0.8) ** 3;
    scratch.camera.set(
      20 - zoom * 8 + (compact ? 0 : pointer.x * 0.5),
      17 - zoom * 5,
      23 - zoom * 9 + Math.sin(time.current * 0.12) * 0.45,
    );
    camera.position.lerp(scratch.camera, 1 - Math.exp(-delta * 3));
    camera.lookAt(0, 1, 0);
    if (time.current > 3 && delta < 0.5 && !sample.current.done) {
      sample.current.frames++;
      sample.current.seconds += delta;
      if (sample.current.seconds >= 3) {
        sample.current.done = true;
        if (sample.current.frames / sample.current.seconds < 24) onSlow();
      }
    }
  });
  return (
    <>
      <ambientLight intensity={1.5} />
      <directionalLight position={[6, 16, 8]} intensity={3} color={skylinePalette.light} />
      <directionalLight position={[-8, 6, -6]} intensity={1.5} color={skylinePalette.fill} />
      <instancedMesh
        ref={mesh}
        args={[undefined, undefined, buildings.length]}
        frustumCulled={false}
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial roughness={0.85} metalness={0.08} />
      </instancedMesh>
      <instancedMesh
        ref={roof}
        args={[undefined, undefined, buildings.length]}
        frustumCulled={false}
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color={skylinePalette.roof} roughness={1} />
      </instancedMesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.04, 0]}>
        <planeGeometry args={[29, 18]} />
        <meshStandardMaterial color={skylinePalette.ground} roughness={1} />
      </mesh>
      <Citizens
        buildings={buildings}
        definitions={definitions}
        events={[]}
        celebrationKey={null}
        lowDetail
        reducedMotion={false}
        reviewers={2}
        followId={null}
        followTarget={followTarget}
        onSelect={noop}
        onInfo={noop}
        onArrival={noop}
      />
    </>
  );
}
function Unavailable({ onFallback }: { onFallback: () => void }) {
  useEffect(onFallback, [onFallback]);
  return null;
}
export default function HeroScene({
  compact,
  entering,
  active,
  onReady,
  onFallback,
}: {
  compact: boolean;
  entering: boolean;
  active: boolean;
  onReady: () => void;
  onFallback: () => void;
}) {
  return (
    <Canvas
      camera={{ position: [20, 17, 23], fov: 38 }}
      dpr={[1, 1.5]}
      frameloop={active ? "always" : "never"}
      gl={{ antialias: !compact, alpha: true, powerPreference: "low-power" }}
      fallback={<Unavailable onFallback={onFallback} />}
      onCreated={({ gl }) => {
        gl.domElement.addEventListener(
          "webglcontextlost",
          (event) => {
            event.preventDefault();
            onFallback();
          },
          { once: true },
        );
      }}
    >
      <Scene compact={compact} entering={entering} onReady={onReady} onSlow={onFallback} />
    </Canvas>
  );
}
