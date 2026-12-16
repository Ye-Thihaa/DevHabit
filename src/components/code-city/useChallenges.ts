import { useEffect, useState } from "react";
import { challengeProgress, challenges } from "./challenges";
import type { ModulePrediction } from "./simulation";
const storageKey = "devhabit:city-challenges:v1";
export function useChallenges(
  before: ModulePrediction[],
  after: ModulePrediction[],
  enabled: boolean,
) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [completed, setCompleted] = useState<string[]>([]);
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    try {
      const value: unknown = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
      if (Array.isArray(value))
        setCompleted(
          value.filter(
            (id): id is string => typeof id === "string" && challenges.some((c) => c.id === id),
          ),
        );
    } catch {
      /* unavailable storage is optional */
    }
    setHydrated(true);
  }, []);
  const active = challenges.find((challenge) => challenge.id === activeId) ?? null;
  const result = active ? challengeProgress(active, before, after) : null;
  const won = Boolean(active && enabled && result?.complete);
  useEffect(() => {
    if (won && activeId)
      setCompleted((current) => (current.includes(activeId) ? current : [...current, activeId]));
  }, [won, activeId]);
  useEffect(() => {
    if (hydrated) {
      try {
        localStorage.setItem(storageKey, JSON.stringify(completed));
      } catch {
        /* optional persistence */
      }
    }
  }, [completed, hydrated]);
  return {
    active,
    result,
    won,
    completed,
    start: setActiveId,
    next: () =>
      setActiveId(
        challenges[(challenges.findIndex((c) => c.id === activeId) + 1) % challenges.length]?.id ??
          null,
      ),
    reset: () => {
      setCompleted([]);
      setActiveId(null);
    },
  };
}
