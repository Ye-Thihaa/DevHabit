import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type { Group } from "three";
import { MemberAvatar } from "./MemberAvatar";
import { CollabLinks } from "./CollabLinks";
import type { TeamLink, TeamPoint } from "./teamTypes";

function GalaxyPlanet({
  point,
  weekIndex,
  selected,
  reducedMotion,
  onSelect,
}: {
  point: TeamPoint;
  weekIndex: number;
  selected: boolean;
  reducedMotion: boolean;
  onSelect: (login: string) => void;
}) {
  const ref = useRef<Group>(null);
  const target = 0.8 + Math.min(1, (point.member.weeks[weekIndex]?.commits ?? 0) / 32);
  useFrame((_, delta) => {
    if (!ref.current) return;
    const next = reducedMotion
      ? target
      : ref.current.scale.x + (target - ref.current.scale.x) * (1 - Math.exp(-delta * 6));
    ref.current.scale.setScalar(next);
  });
  return (
    <group position={point.position}>
      <group ref={ref}>
        <MemberAvatar
          point={{ ...point, position: [0, 0, 0] }}
          robot={false}
          selected={selected}
          reducedMotion={reducedMotion}
          onSelect={onSelect}
        />
      </group>
    </group>
  );
}

export function TeamGalaxy({
  points,
  weekIndex,
  selectedLogin,
  reducedMotion,
  lowDetail,
  onSelect,
}: {
  points: TeamPoint[];
  weekIndex: number;
  selectedLogin: string | null;
  reducedMotion: boolean;
  lowDetail: boolean;
  onSelect: (login: string) => void;
}) {
  const links = useMemo(() => {
    const result: TeamLink[] = [];
    points.forEach((point, index) =>
      points.slice(index + 1).forEach((other) => {
        const touched = point.member.weeks[weekIndex]?.modulesTouched ?? [];
        if (
          other.member.weeks[weekIndex]?.modulesTouched.some((id) => touched.includes(id)) ||
          ((point.member.weeks[weekIndex]?.prsReviewed ?? 0) > 0 &&
            (other.member.weeks[weekIndex]?.prsOpened ?? 0) > 0)
        )
          result.push({ from: point.position, to: other.position, color: point.member.color });
      }),
    );
    return result.slice(0, 38);
  }, [points, weekIndex]);
  return (
    <group>
      {points.map((point) => (
        <GalaxyPlanet
          key={point.member.login}
          point={point}
          weekIndex={weekIndex}
          selected={selectedLogin === point.member.login}
          reducedMotion={reducedMotion}
          onSelect={onSelect}
        />
      ))}
      {!reducedMotion && (
        <CollabLinks links={links} reducedMotion={reducedMotion} lowDetail={lowDetail} />
      )}
    </group>
  );
}
