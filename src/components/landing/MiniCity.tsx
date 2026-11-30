import { Component, lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { citySearchSchema } from "../code-city/savedViews";
import { copy } from "./copy";
import { MiniSkyline } from "./MiniSkyline";
import { Reveal } from "./Reveal";
const MiniCityScene = lazy(() => import("./MiniCityScene"));
const citySearch = citySearchSchema.parse({});

class MiniBoundary extends Component<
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
export function MiniCity({ reducedMotion, paused }: { reducedMotion: boolean; paused: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [level, setLevel] = useState(50),
    [entered, setEntered] = useState(false),
    [active, setActive] = useState(false),
    [fallback, setFallback] = useState(false),
    [ready, setReady] = useState(false);
  const fail = useCallback(() => setFallback(true), []);
  const loaded = useCallback(() => setReady(true), []);
  useEffect(() => {
    let inView = false;
    const visibility = () => setActive(inView && !document.hidden);
    const observer =
      typeof IntersectionObserver === "undefined"
        ? null
        : new IntersectionObserver(
            ([entry]) => {
              inView = entry?.isIntersecting ?? false;
              if (inView) setEntered(true);
              visibility();
            },
            { rootMargin: "100px" },
          );
    if (ref.current) observer?.observe(ref.current);
    if (!observer) {
      inView = true;
      setEntered(true);
      visibility();
    }
    document.addEventListener("visibilitychange", visibility);
    return () => {
      observer?.disconnect();
      document.removeEventListener("visibilitychange", visibility);
    };
  }, []);
  const scale = 0.4 + level / 100;
  return (
    <section className="landing-section" aria-labelledby="landing-mini-title">
      <Reveal className="landing-playground">
        <div className="landing-playground-copy">
          <h2 id="landing-mini-title">{copy.mini.title}</h2>
          <p>{copy.mini.body}</p>
          <label htmlFor="landing-activity">
            {copy.mini.slider}
            <output htmlFor="landing-activity">
              {level}
              {copy.mini.values}
            </output>
          </label>
          <input
            id="landing-activity"
            type="range"
            min="0"
            max="100"
            value={level}
            onChange={(event) => setLevel(Number(event.target.value))}
            aria-label={copy.mini.slider}
          />
          <div className="landing-slider-labels">
            <span>{copy.mini.low}</span>
            <span>{copy.mini.high}</span>
          </div>
          <Link to="/analytics/code-city" search={citySearch} className="landing-enter">
            {copy.mini.enter}
            <ArrowUpRight size={20} aria-hidden="true" />
          </Link>
        </div>
        <div ref={ref} className="landing-mini-view" role="img" aria-label={copy.mini.scene}>
          <div
            className={`landing-mini-static ${ready && !fallback && !reducedMotion ? "landing-mini-static-hidden" : ""}`}
          >
            <MiniSkyline scale={scale} />
          </div>
          {entered && !reducedMotion && !fallback && (
            <div className="landing-mini-canvas" aria-hidden="true">
              <MiniBoundary onFallback={fail}>
                <Suspense fallback={null}>
                  <MiniCityScene
                    scale={scale}
                    active={active}
                    instant={paused}
                    onFallback={fail}
                    onReady={loaded}
                  />
                </Suspense>
              </MiniBoundary>
            </div>
          )}
          {(reducedMotion || fallback) && (
            <p className="landing-mini-fallback">{copy.mini.fallback}</p>
          )}
        </div>
      </Reveal>
    </section>
  );
}
