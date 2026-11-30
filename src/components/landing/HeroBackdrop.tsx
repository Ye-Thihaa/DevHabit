import { Component, lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { copy } from "./copy";
import { skyline } from "./skyline";
import { skylinePalette } from "./palette";
const HeroScene = lazy(() => import("./HeroScene"));
class SceneBoundary extends Component<
  { children: ReactNode; onFallback: () => void },
  { failed: boolean }
> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override componentDidCatch() {
    this.props.onFallback();
  }
  override render() {
    return this.state.failed ? null : this.props.children;
  }
}
export function HeroBackdrop({
  entering,
  paused,
  onReducedMotion,
}: {
  entering: boolean;
  paused: boolean;
  onReducedMotion: (value: boolean) => void;
}) {
  const [mounted, setMounted] = useState(false),
    [reduced, setReduced] = useState(true),
    [compact, setCompact] = useState(false),
    [active, setActive] = useState(true),
    [staticView, setStaticView] = useState(false),
    [ready, setReady] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const fallback = useCallback(() => setStaticView(true), []),
    loaded = useCallback(() => setReady(true), []);
  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)"),
      small = window.matchMedia("(max-width: 767px)");
    const update = () => {
      setReduced(motion.matches);
      setCompact(small.matches);
      onReducedMotion(motion.matches);
    };
    update();
    setMounted(true);
    motion.addEventListener("change", update);
    small.addEventListener("change", update);
    let inView = true;
    const visibility = () => setActive(!document.hidden && inView);
    document.addEventListener("visibilitychange", visibility);
    const observer =
      typeof IntersectionObserver === "undefined"
        ? null
        : new IntersectionObserver(([entry]) => {
            inView = entry?.isIntersecting ?? false;
            visibility();
          });
    if (ref.current) observer?.observe(ref.current);
    visibility();
    return () => {
      motion.removeEventListener("change", update);
      small.removeEventListener("change", update);
      document.removeEventListener("visibilitychange", visibility);
      observer?.disconnect();
    };
  }, [onReducedMotion]);
  const animated = mounted && !reduced && !staticView;
  return (
    <>
      <div
        ref={ref}
        className={`landing-backdrop ${entering ? "landing-backdrop-entering" : ""}`}
        role="img"
        aria-label={copy.scene}
      >
        <svg
          viewBox="0 0 900 500"
          className={`landing-skyline ${animated && ready ? "landing-skyline-hidden" : ""}`}
          aria-hidden="true"
        >
          <path d="M50 360 450 150 850 360 450 550Z" fill={skylinePalette.ground} />
          {skyline.map((building, i) => {
            const col = i % 8,
              row = Math.floor(i / 8),
              x = 170 + col * 53 + row * 51,
              y = 275 + row * 26 - col * 14,
              h = building.height * 15;
            return (
              <g key={building.id}>
                <path d={`M${x} ${y}v-${h}l25 12v${h}Z`} fill={skylinePalette.shadow} />
                <path d={`M${x + 25} ${y + 12}v-${h}l25-13v${h}Z`} fill={building.color} />
                <path d={`M${x} ${y - h}l25-13 25 12-25 13Z`} fill={skylinePalette.roof} />
              </g>
            );
          })}
        </svg>
        {animated && (
          <div className="landing-canvas" aria-hidden="true">
            <SceneBoundary onFallback={fallback}>
              <Suspense fallback={null}>
                <HeroScene
                  compact={compact}
                  entering={entering}
                  active={active && !paused}
                  onReady={loaded}
                  onFallback={fallback}
                />
              </Suspense>
            </SceneBoundary>
          </div>
        )}
      </div>
      <button
        className="landing-detail-toggle"
        onClick={() => {
          setStaticView((value) => !value);
          setReady(false);
        }}
        aria-pressed={staticView || reduced}
        disabled={reduced}
      >
        {reduced ? copy.staticNotice : staticView ? copy.animatedView : copy.staticView}
      </button>
      {(staticView || reduced) && (
        <span className="landing-static-notice">{copy.staticNotice}</span>
      )}
    </>
  );
}
