import { Bug, Flame, GitCommitHorizontal } from "lucide-react";
import type { CSSProperties } from "react";
import { copy } from "./copy";
const icons = { commits: GitCommitHorizontal, bugs: Bug, streak: Flame };
export function StatChip({ index }: { index: number }) {
  const stat = copy.stats[index]!;
  const Icon = icons[stat.icon];
  return (
    <div
      className={`landing-stat landing-stat-${index}`}
      style={{ "--delay": `${index * -1.8}s` } as CSSProperties}
    >
      <Icon size={19} aria-hidden="true" />
      <span>
        <strong>{stat.value}</strong>
        <span>{stat.label}</span>
      </span>
    </div>
  );
}
