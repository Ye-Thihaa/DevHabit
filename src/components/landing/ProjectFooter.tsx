import { Github, ArrowUpRight } from "lucide-react";
import { copy } from "./copy";
export function ProjectFooter() {
  return (
    <footer className="landing-project-footer">
      <div>
        <a href="/" className="landing-footer-brand">
          {copy.brand}
        </a>
        <p>{copy.footerEventName}</p>
        <p>{copy.footer}</p>
        <a href={copy.repoUrl} target="_blank" rel="noreferrer" className="landing-repo-link">
          <Github size={18} aria-hidden="true" />
          {copy.github}
          <ArrowUpRight size={16} aria-hidden="true" />
        </a>
      </div>
      <a href={copy.repoUrl} target="_blank" rel="noreferrer" className="landing-qr">
        <img src="/devhabit-repo-qr.svg" width="128" height="128" loading="lazy" alt={copy.qrAlt} />
        <span>{copy.qrCaption}</span>
      </a>
    </footer>
  );
}
