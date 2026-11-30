import { forceCenter, forceCollide, forceManyBody, forceSimulation } from "d3-force-3d";
import { useMemo } from "react";
import type { MemberActivity, TeamPoint } from "./teamTypes";

export function useTeamLayout(members: MemberActivity[], offset: number): TeamPoint[] {
  return useMemo(() => {
    const nodes = members.slice(0, 24).map((member, index) => ({
      member,
      x: Math.cos(index * 2.4) * 4,
      y: 3 + Math.sin(index * 1.3) * 3,
      z: Math.sin(index * 2.4) * 4,
    }));
    forceSimulation(nodes, 3)
      .force("charge", forceManyBody().strength(-12))
      .force("collision", forceCollide(2))
      .force("center", forceCenter(0, 4, 0))
      .stop()
      .tick(100);
    return nodes.map((node) => ({
      member: node.member,
      position: [node.x + offset, node.y, node.z],
    }));
  }, [members, offset]);
}
