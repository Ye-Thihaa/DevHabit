import { useFrame } from "@react-three/fiber";
import { useCursor } from "@react-three/drei";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import type { TeamPoint } from "./teamTypes";

function Portrait({ url }: { url: string }) {
  const [texture, setTexture] = useState<THREE.Texture | null>(null);
  useEffect(() => {
    if (!url) return;
    let active = true;
    const loaded = new THREE.TextureLoader().load(
      url,
      (value) => {
        value.colorSpace = THREE.SRGBColorSpace;
        if (active) setTexture(value);
      },
      undefined,
      () => {
        if (active) setTexture(null);
      },
    );
    return () => {
      active = false;
      loaded.dispose();
    };
  }, [url]);
  return (
    <mesh position={[0, 0.12, 0.82]}>
      <circleGeometry args={[0.42, 24]} />
      {texture ? (
        <meshBasicMaterial map={texture} side={THREE.DoubleSide} />
      ) : (
        <meshBasicMaterial color="#e2e8f0" />
      )}
    </mesh>
  );
}

export function MemberAvatar({
  point,
  robot,
  selected,
  reducedMotion,
  onSelect,
  happy = false,
}: {
  point: TeamPoint;
  robot: boolean;
  selected: boolean;
  reducedMotion: boolean;
  onSelect: (login: string) => void;
  happy?: boolean;
}) {
  const ref = useRef<THREE.Group>(null);
  const arm = useRef<THREE.Mesh>(null);
  const eyes = useRef<THREE.Group>(null);
  const [hovered, setHovered] = useState(false);
  useCursor(hovered);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const time = clock.elapsedTime;
    ref.current.position.y =
      point.position[1] +
      (reducedMotion
        ? 0
        : happy
          ? Math.abs(Math.sin(time * 7)) * 0.6
          : Math.sin(time * 1.7 + point.position[0]) * 0.12);
    if (arm.current)
      arm.current.rotation.z = hovered && !reducedMotion ? -1.6 + Math.sin(time * 8) * 0.35 : -0.3;
    if (eyes.current)
      eyes.current.scale.y =
        !reducedMotion && Math.sin(time * 0.7 + point.position[0]) > 0.995 ? 0.1 : 1;
  });
  return (
    <group
      ref={ref}
      position={point.position}
      onClick={(event) => {
        event.stopPropagation();
        onSelect(point.member.login);
      }}
      onPointerOver={(event) => {
        event.stopPropagation();
        setHovered(true);
      }}
      onPointerOut={() => setHovered(false)}
    >
      <mesh>
        <icosahedronGeometry args={[robot ? 0.5 : 0.8, 1]} />
        <meshStandardMaterial
          color={point.member.color}
          emissive={point.member.color}
          emissiveIntensity={selected || hovered ? 1.1 : 0.25}
          roughness={0.5}
        />
      </mesh>
      {!robot && <Portrait url={point.member.avatarUrl} />}
      {robot && (
        <>
          <mesh position={[0, 0.62, 0]}>
            <boxGeometry args={[0.65, 0.5, 0.5]} />
            <meshStandardMaterial color={point.member.color} />
          </mesh>
          <group ref={eyes} position={[0, 0.65, 0.26]}>
            {[-0.15, 0.15].map((x) => (
              <mesh key={x} position={[x, 0, 0]}>
                <boxGeometry args={[0.1, 0.12, 0.03]} />
                <meshBasicMaterial color="#090d16" />
              </mesh>
            ))}
          </group>
          <mesh ref={arm} position={[0.57, 0.05, 0]}>
            <boxGeometry args={[0.18, 0.65, 0.2]} />
            <meshStandardMaterial color={point.member.color} />
          </mesh>
          {[-0.23, 0.23].map((x) => (
            <mesh key={x} position={[x, -0.5, 0]}>
              <boxGeometry args={[0.22, 0.4, 0.3]} />
              <meshStandardMaterial color="#94a3b8" />
            </mesh>
          ))}
        </>
      )}
      {selected && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.65, 0]}>
          <torusGeometry args={[1, 0.04, 6, 32]} />
          <meshBasicMaterial color="#ffffff" />
        </mesh>
      )}
    </group>
  );
}
