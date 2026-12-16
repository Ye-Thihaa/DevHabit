import { Canvas, useFrame } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { miniBuildings } from "./skyline";
import { skylinePalette } from "./palette";

function Buildings({
  scale,
  instant,
  onReady,
}: {
  scale: number;
  instant: boolean;
  onReady: () => void;
}) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const heights = useRef(miniBuildings.map((building) => building.height * scale));
  const ready = useRef(false);
  const scratch = useMemo(() => ({ object: new THREE.Object3D(), color: new THREE.Color() }), []);
  useLayoutEffect(() => {
    miniBuildings.forEach((building, index) =>
      mesh.current?.setColorAt(index, scratch.color.set(building.color)),
    );
    if (mesh.current?.instanceColor) mesh.current.instanceColor.needsUpdate = true;
  }, [scratch]);
  useFrame(({ camera, invalidate }, delta) => {
    camera.lookAt(0, 0.8, 0);
    let moving = false;
    miniBuildings.forEach((building, index) => {
      if (!instant && Math.abs(heights.current[index]! - building.height * scale) > 0.001)
        moving = true;
      const height = instant
        ? building.height * scale
        : THREE.MathUtils.lerp(
            heights.current[index]!,
            building.height * scale,
            1 - Math.exp(-Math.min(delta, 0.05) * 10),
          );
      heights.current[index] = height;
      scratch.object.position.set(building.x, height / 2, building.z);
      scratch.object.scale.set(building.width, height, building.depth);
      scratch.object.updateMatrix();
      mesh.current?.setMatrixAt(index, scratch.object.matrix);
    });
    if (mesh.current) mesh.current.instanceMatrix.needsUpdate = true;
    if (!ready.current) {
      ready.current = true;
      onReady();
    }
    if (moving) invalidate();
  });
  return (
    <>
      <ambientLight intensity={1.6} />
      <directionalLight position={[4, 10, 6]} intensity={2} color={skylinePalette.light} />
      <instancedMesh
        ref={mesh}
        args={[undefined, undefined, miniBuildings.length]}
        frustumCulled={false}
      >
        <boxGeometry />
        <meshStandardMaterial roughness={0.9} />
      </instancedMesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]}>
        <planeGeometry args={[12, 10]} />
        <meshStandardMaterial color={skylinePalette.ground} />
      </mesh>
    </>
  );
}
function Unavailable({ onFallback }: { onFallback: () => void }) {
  useEffect(onFallback, [onFallback]);
  return null;
}
export default function MiniCityScene({
  scale,
  active,
  onFallback,
  instant,
  onReady,
}: {
  scale: number;
  active: boolean;
  onFallback: () => void;
  instant: boolean;
  onReady: () => void;
}) {
  return (
    <Canvas
      camera={{ position: [10, 9, 12], fov: 38 }}
      dpr={[1, 1.5]}
      frameloop={active ? "demand" : "never"}
      gl={{ antialias: false, powerPreference: "low-power" }}
      fallback={<Unavailable onFallback={onFallback} />}
    >
      <Buildings scale={scale} instant={instant} onReady={onReady} />
    </Canvas>
  );
}
