import { miniBuildings } from "./skyline";
import { skylinePalette } from "./palette";

export function MiniSkyline({ scale = 1 }: { scale?: number }) {
  return (
    <svg viewBox="0 0 480 290" className="landing-mini-skyline" aria-hidden="true">
      <path d="M30 160 240 55 450 160 240 275Z" fill={skylinePalette.ground} />
      {miniBuildings.map((building, i) => {
        const x = 150 + (i % 4) * 42 - Math.floor(i / 4) * 42;
        const y = 95 + (i % 4) * 21 + Math.floor(i / 4) * 21;
        const h = building.height * scale * 23;
        return (
          <g key={building.id}>
            <path d={`M${x} ${y}v-${h}l29 14v${h}Z`} fill={skylinePalette.shadow} />
            <path d={`M${x + 29} ${y + 14}v-${h}l29-14v${h}Z`} fill={building.color} />
            <path d={`M${x} ${y - h}l29-14 29 14-29 14Z`} fill={skylinePalette.roof} />
          </g>
        );
      })}
    </svg>
  );
}
