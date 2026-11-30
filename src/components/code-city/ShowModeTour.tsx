import { useEffect, useRef, useState } from "react";
import type { TeamMode } from "./teamTypes";

export function ShowModeTour({
  enabled,
  reducedMotion,
  logins,
  onMode,
  onMember,
  onPlaying,
  onTouring,
  onCitizenRide,
}: {
  enabled: boolean;
  reducedMotion: boolean;
  logins: string[];
  onMode: (mode: TeamMode) => void;
  onMember: (login: string | null) => void;
  onPlaying: (playing: boolean) => void;
  onTouring: (touring: boolean) => void;
  onCitizenRide: () => void;
}) {
  const [touring, setTouring] = useState(false);
  const lastInteraction = useRef(0);
  useEffect(() => {
    if (!enabled || reducedMotion) {
      setTouring(false);
      onTouring(false);
      onPlaying(false);
      return;
    }
    lastInteraction.current = Date.now();
    let step = -1;
    let lastStep = 0;
    const stop = () => {
      lastInteraction.current = Date.now();
      step = -1;
      setTouring(false);
      onTouring(false);
      onPlaying(false);
    };
    const events = ["pointerdown", "pointermove", "keydown", "wheel"] as const;
    events.forEach((name) => window.addEventListener(name, stop, { passive: true }));
    const timer = window.setInterval(() => {
      if (Date.now() - lastInteraction.current < 20_000) return;
      if (Date.now() - lastStep < 5500) return;
      lastStep = Date.now();
      step = (step + 1) % (logins.length + 2);
      setTouring(true);
      onTouring(true);
      onPlaying(true);
      onMode(step === 0 ? "city" : step === 1 ? "galaxy" : "split");
      onMember(step < 2 ? null : (logins[step - 2] ?? null));
      if (step === 0) onCitizenRide();
    }, 500);
    return () => {
      window.clearInterval(timer);
      events.forEach((name) => window.removeEventListener(name, stop));
      onTouring(false);
      onPlaying(false);
    };
  }, [enabled, reducedMotion, logins, onMode, onMember, onPlaying, onTouring, onCitizenRide]);
  if (!enabled) return null;
  return (
    <p className="text-sm text-muted-foreground" role="status">
      {reducedMotion
        ? "Automatic tour is paused for reduced motion."
        : touring
          ? "Show tour is exploring. Touch the screen or press a key to take control."
          : "Show mode is ready. The tour starts after 20 seconds without interaction."}
    </p>
  );
}
