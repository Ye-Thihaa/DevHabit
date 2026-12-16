import { useState } from "react";
import { GitPullRequestArrow, SlidersHorizontal, Users } from "lucide-react";
import { posterCopy as copy } from "./copy";
import "./poster.css";

const icons = { flow: GitPullRequestArrow, plan: SlidersHorizontal, team: Users };
export type PosterVariant = "background" | "plain";

function Portrait({ person }: { person: (typeof copy.team)[number] }) {
  const [failed, setFailed] = useState(false);
  return (
    <span className="vinyl-avatar">
      {failed ? (
        person.name
          .split(" ")
          .slice(0, 2)
          .map((name) => name[0])
          .join("")
      ) : (
        <img src={person.localAvatar} alt="" onError={() => setFailed(true)} />
      )}
    </span>
  );
}

export function Poster({ variant = "background" }: { variant?: PosterVariant }) {
  return (
    <main
      className={`vinyl-poster vinyl-${variant}`}
      id="vinyl-poster"
      aria-label={`${copy.projectName} platform poster`}
    >
      <div className="vinyl-content">
        <header className="vinyl-heading" data-poster-block>
          <p className="vinyl-platform" data-print-text>
            {copy.platform}
          </p>
          <div className="vinyl-brand">
            <img src="/poster/assets/logo.svg" alt="" data-safe />
            <h1 data-print-text>{copy.projectName}</h1>
          </div>
          <h2 className="vinyl-tagline" data-print-text>
            {copy.tagline}
          </h2>
        </header>
        <figure className="vinyl-dashboard" data-poster-block>
          <div className="vinyl-frame-bar">
            <span className="vinyl-window-dots" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            <span data-print-text>{copy.frameLabel}</span>
          </div>
          <img
            src="/poster/assets/dashboard.png"
            alt={copy.screenshotAlt}
            className="vinyl-dashboard-image"
            data-safe
          />
          <figcaption data-print-text>{copy.dashboardCaption}</figcaption>
        </figure>
        <section className="vinyl-feature-section" aria-label={copy.platform} data-poster-block>
          <div className="vinyl-features">
            {copy.features.map((feature) => {
              const Icon = icons[feature.icon];
              return (
                <article key={feature.title}>
                  <Icon size={104} strokeWidth={2} aria-hidden="true" />
                  <div>
                    <h3 data-print-text>{feature.title}</h3>
                  </div>
                </article>
              );
            })}
          </div>
          <p className="vinyl-principle" data-print-text>
            {copy.teamPrinciple}
          </p>
        </section>
        <section className="vinyl-how" aria-labelledby="vinyl-how-title" data-poster-block>
          <h2 id="vinyl-how-title" data-print-text>
            {copy.howTitle}
          </h2>
          <ol>
            {copy.steps.map((step, index) => (
              <li key={step}>
                <span data-print-text>{index + 1}</span>
                <p data-print-text>{step}</p>
              </li>
            ))}
          </ol>
        </section>
        <footer className="vinyl-footer" data-poster-block>
          <div className="vinyl-footer-details">
            <h2 data-print-text>{copy.teamTitle}</h2>
            <ul className="vinyl-team">
              {copy.team.map((person) => (
                <li key={person.login}>
                  <Portrait person={person} />
                  <span data-print-text>{person.name}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="vinyl-qr">
            <img
              src="/poster/assets/repo-qr.svg"
              alt={`${copy.scan}: ${copy.repoUrl}`}
              data-qr
              data-safe
            />
            <p data-print-text>{copy.scan}</p>
          </div>
          <p className="vinyl-repo" data-print-text>
            {copy.repoLabel}
          </p>
        </footer>
      </div>
    </main>
  );
}
