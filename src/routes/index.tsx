import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowDown, Terminal, Pause, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { EnterButton } from "@/components/landing/EnterButton";
import { FeatureCard } from "@/components/landing/FeatureCard";
import { HeroBackdrop } from "@/components/landing/HeroBackdrop";
import { StatChip } from "@/components/landing/StatChip";
import { copy } from "@/components/landing/copy";
import { citySearchSchema } from "@/components/code-city/savedViews";
import { OverviewSections } from "@/components/landing/OverviewSections";
import { MiniCity } from "@/components/landing/MiniCity";
import { TeamSection } from "@/components/landing/TeamSection";
import { ProjectSections } from "@/components/landing/ProjectSections";
import { ProjectFooter } from "@/components/landing/ProjectFooter";
import "@/components/landing/landing.css";
import "@/components/landing/sections.css";

const citySearch = citySearchSchema.parse({});

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: copy.title },
      { name: "description", content: copy.description },
      { property: "og:title", content: copy.title },
      { property: "og:description", content: copy.description },
    ],
  }),
  component: Landing,
});

function Landing() {
  const navigate = useNavigate();
  const [entering, setEntering] = useState(false),
    [reduced, setReduced] = useState(true),
    [paused, setPaused] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  const enter = () => {
    if (entering) return;
    setEntering(true);
    timer.current = setTimeout(
      () => {
        void navigate({ to: "/analytics/code-city", search: citySearch });
      },
      reduced ? 0 : 800,
    );
  };
  return (
    <div className={`landing dark ${paused ? "landing-paused" : ""}`}>
      <a href="#main" className="landing-skip">
        {copy.skip}
      </a>
      <header className="landing-header">
        <Link to="/" className="landing-brand">
          <span className="landing-logo">
            <Terminal size={16} aria-hidden="true" />
          </span>
          {copy.brand}
        </Link>
        <nav aria-label={copy.brand}>
          <a href="#explore">{copy.features[0].title}</a>
          <Link to="/login">{copy.login}</Link>
        </nav>
      </header>
      <main id="main">
        <section className={`landing-hero ${entering ? "landing-entering" : ""}`}>
          <HeroBackdrop entering={entering} paused={paused} onReducedMotion={setReduced} />
          <div className="landing-hero-copy">
            <h1>
              {copy.headline.map((line, i) => (
                <span key={line} style={{ animationDelay: `${i * 100}ms` }}>
                  {line}
                </span>
              ))}
            </h1>
            <p className="landing-subtitle">{copy.subtitle}</p>
            <div className="landing-actions">
              <EnterButton entering={entering} onEnter={enter} />
              <Link className="landing-show" to="/analytics/code-city" search={citySearch}>
                <Play size={16} aria-hidden="true" />
                {copy.show}
              </Link>
            </div>
            <p className="landing-show-hint">{copy.showHint}</p>
          </div>
          <div className="landing-stats" aria-label={copy.activity}>
            {copy.stats.map((stat, index) => (
              <StatChip key={stat.icon} index={index} />
            ))}
          </div>
          <div className="landing-hero-foot">
            <div>
              <p>{copy.cityNote}</p>
            </div>
            <button
              className="landing-motion-toggle"
              onClick={() => setPaused((value) => !value)}
              aria-label={paused ? copy.motionOn : copy.motionOff}
              aria-pressed={paused}
            >
              {paused ? <Play size={17} /> : <Pause size={17} />}
            </button>
            <a href="#explore" aria-label={copy.explore}>
              <ArrowDown size={20} />
            </a>
          </div>
        </section>
        <OverviewSections />
        <section id="explore" className="landing-features">
          <div className="landing-section-title">
            <h2>{copy.explore}</h2>
            <p>{copy.exploreBody}</p>
          </div>
          <div className="landing-feature-grid">
            {copy.features.map((feature, index) => (
              <FeatureCard key={feature.id} index={index} />
            ))}
          </div>
        </section>
        <MiniCity reducedMotion={reduced} paused={paused} />
        <TeamSection />
        <ProjectSections />
        <section className="landing-final">
          <div>
            <h2>{copy.finalTitle}</h2>
            <p>{copy.finalBody}</p>
          </div>
          <EnterButton entering={entering} onEnter={enter} />
        </section>
      </main>
      <ProjectFooter />
    </div>
  );
}
