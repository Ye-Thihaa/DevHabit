import type { CityEvent, EventStatus } from "./events";
export function EventFeed({
  events,
  mode,
  status,
  onMode,
  kidLabels,
}: {
  events: CityEvent[];
  mode: "demo" | "live" | "paused";
  status: EventStatus;
  onMode: (mode: "demo" | "live" | "paused") => void;
  kidLabels: boolean;
}) {
  return (
    <section
      aria-label="Activity event feed"
      className="min-w-0 rounded-xl border border-border bg-card p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">{kidLabels ? "What’s happening" : "Activity feed"}</h2>
        <label className="text-sm">
          Feed{" "}
          <select
            aria-label="Event feed mode"
            value={mode}
            onChange={(e) => onMode(e.target.value as typeof mode)}
            className="ml-2 h-11 rounded-md border border-input bg-background px-3"
          >
            <option value="paused">Paused</option>
            <option value="demo">Demo</option>
            <option value="live">Live</option>
          </select>
        </label>
      </div>
      <p className="my-2 text-xs text-muted-foreground" role="status">
        {status === "demo"
          ? "Simulated events · Real member names, fictional activity"
          : status === "unavailable"
            ? "Live webhooks are not connected. Choose Demo to explore."
            : status === "paused"
              ? "Feed paused"
              : "Live GitHub events"}
      </p>
      <ol
        className="max-h-48 space-y-2 overflow-y-auto text-sm"
        aria-live="polite"
        aria-relevant="additions"
      >
        {events.slice(0, 6).map((event) => (
          <li
            key={event.id}
            className="motion-safe:animate-in motion-safe:fade-in border-t border-border py-2"
          >
            <span className="font-medium">{event.memberName}</span>{" "}
            {kidLabels
              ? `${event.kind === "merge" ? "finished an idea" : event.kind === "review" ? "did a buddy check" : "fixed a problem"} in ${event.moduleName}`
              : event.message.slice(event.memberName.length).trim()}{" "}
            <span className="text-xs text-muted-foreground">· simulated</span>
          </li>
        ))}
      </ol>
      {!events.length && (
        <p className="text-sm text-muted-foreground">
          Choose Demo for a new story every 3–6 seconds.
        </p>
      )}
    </section>
  );
}
