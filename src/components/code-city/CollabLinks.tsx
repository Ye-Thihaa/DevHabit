import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { TeamLink } from "./teamTypes";

export function CollabLinks({
  links,
  reducedMotion,
  lowDetail,
  replayKey = 0,
  sparks = false,
  flowSpeed = 1,
}: {
  links: TeamLink[];
  reducedMotion: boolean;
  lowDetail: boolean;
  replayKey?: number;
  sparks?: boolean;
  flowSpeed?: number;
}) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const started = useRef(0);
  const particlesPerLink = lowDetail ? 3 : 10;
  const count = Math.min(lowDetail ? 96 : 384, links.length * particlesPerLink);
  const scratch = useMemo(
    () => ({
      matrix: new THREE.Matrix4(),
      position: new THREE.Vector3(),
      quaternion: new THREE.Quaternion(),
      scale: new THREE.Vector3(),
      color: new THREE.Color(),
    }),
    [],
  );
  useEffect(() => {
    started.current = 0;
  }, [replayKey]);
  useFrame(({ clock }, delta) => {
    if (!mesh.current || !links.length) return;
    started.current += delta;
    for (let index = 0; index < count; index++) {
      const link = links[Math.floor(index / particlesPerLink) % links.length];
      if (!link) continue;
      const t = reducedMotion
        ? (index % particlesPerLink) / particlesPerLink
        : ((index % particlesPerLink) / particlesPerLink +
            (sparks ? started.current : clock.elapsedTime) * 0.35 * flowSpeed) %
          1;
      scratch.position.set(
        THREE.MathUtils.lerp(link.from[0], link.to[0], t),
        THREE.MathUtils.lerp(link.from[1], link.to[1], t) +
          (sparks ? Math.sin(t * Math.PI) * 2 : 0),
        THREE.MathUtils.lerp(link.from[2], link.to[2], t),
      );
      scratch.scale.setScalar(sparks && started.current > 2.8 ? 0 : sparks ? 0.07 : 0.035);
      scratch.matrix.compose(scratch.position, scratch.quaternion, scratch.scale);
      mesh.current.setMatrixAt(index, scratch.matrix);
      mesh.current.setColorAt(index, scratch.color.set(link.color));
    }
    mesh.current.instanceMatrix.needsUpdate = true;
    if (mesh.current.instanceColor) mesh.current.instanceColor.needsUpdate = true;
  });
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, count]} raycast={() => null}>
      <sphereGeometry args={[1, 4, 4]} />
      <meshBasicMaterial toneMapped={false} />
    </instancedMesh>
  );
}
