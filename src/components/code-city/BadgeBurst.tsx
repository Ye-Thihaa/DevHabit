import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";

export function BadgeBurst({
  burstKey,
  position,
  lowDetail,
}: {
  burstKey: string;
  position: [number, number, number];
  lowDetail: boolean;
}) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const age = useRef(0);
  const object = useMemo(() => new THREE.Object3D(), []);
  useEffect(() => {
    age.current = 0;
  }, [burstKey]);
  const count = lowDetail ? 24 : 96;
  useFrame((_, delta) => {
    age.current += delta;
    if (!mesh.current) return;
    const t = age.current;
    for (let i = 0; i < count; i++) {
      const angle = i * 2.39996;
      const radius = t * (1 + (i % 7) / 4);
      object.position.set(
        position[0] + Math.cos(angle) * radius,
        position[1] + 1 + t * (2 + (i % 3)) - t * t * 1.4,
        position[2] + Math.sin(angle) * radius,
      );
      object.scale.setScalar(t > 2.3 ? 0 : Math.max(0, 0.09 * (1 - t / 2.3)));
      object.rotation.set(angle + t, t * 3, angle);
      object.updateMatrix();
      mesh.current.setMatrixAt(i, object.matrix);
    }
    mesh.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, count]} raycast={() => null}>
      <boxGeometry />
      <meshBasicMaterial color="#fbbf24" />
    </instancedMesh>
  );
}
