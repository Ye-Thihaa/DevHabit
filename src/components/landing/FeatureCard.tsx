import { useEffect, useRef } from "react";
import { copy } from "./copy";
export function FeatureCard({ index }: { index: number }) {
  const ref = useRef<HTMLElement>(null);
  const feature = copy.features[index]!;
  useEffect(() => {
    const element = ref.current;
    if (!element || !("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          element.classList.add("landing-revealed");
          observer.disconnect();
        }
      },
      { threshold: 0.15 },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return (
    <article className="landing-feature" ref={ref}>
      <div className={`landing-mini landing-mini-${feature.id}`} aria-hidden="true">
        {Array.from({ length: feature.id === "team" ? 5 : 7 }, (_, i) => (
          <i key={i} />
        ))}
      </div>
      <h3>{feature.title}</h3>
      <p>{feature.body}</p>
    </article>
  );
}
