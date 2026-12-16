import { ArrowUpRight, LoaderCircle } from "lucide-react";
import { copy } from "./copy";
export function EnterButton({ entering, onEnter }: { entering: boolean; onEnter: () => void }) {
  return (
    <button
      className="landing-enter"
      onClick={onEnter}
      disabled={entering}
      aria-label={copy.enter}
      aria-busy={entering}
    >
      {entering ? copy.entering : copy.enter}
      {entering ? <LoaderCircle size={20} className="animate-spin" /> : <ArrowUpRight size={22} />}
    </button>
  );
}
