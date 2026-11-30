import { useEffect, useMemo, useState } from "react";
import { GitHubWebhookEventSource, SimulatedEventSource } from "./events";
import type { CityEvent, EventStatus } from "./events";
import type { TeamMember } from "./teamTypes";
export function useEventSource(members: TeamMember[], modules: { id: string; name: string }[]) {
  const [mode, setMode] = useState<"demo" | "live" | "paused">("paused");
  const [status, setStatus] = useState<EventStatus>("paused");
  const [events, setEvents] = useState<CityEvent[]>([]);
  const source = useMemo(
    () =>
      mode === "live" ? new GitHubWebhookEventSource() : new SimulatedEventSource(members, modules),
    [members, modules, mode],
  );
  useEffect(() => {
    if (mode === "paused") {
      setStatus("paused");
      return;
    }
    return source.subscribe(
      (event) => setEvents((current) => [event, ...current].slice(0, 12)),
      setStatus,
    );
  }, [mode, source]);
  return { mode, setMode, status, events };
}
