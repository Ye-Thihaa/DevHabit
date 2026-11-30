import { useState } from "react";
import { UserRound, Footprints, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CITIZEN_COLORS, sanitizeCitizenName } from "./citizenBehaviors";
import type { CitizenDefinition, CitizenInfo, VisitorCitizen } from "./citizenBehaviors";

export function CitizenCard({
  citizen,
  onRelease,
}: {
  citizen: CitizenInfo | null;
  onRelease: () => void;
}) {
  if (!citizen) return null;
  return (
    <section
      aria-label="Followed citizen"
      className="flex min-w-0 items-start gap-3 rounded-xl border border-border bg-card p-4"
    >
      <div
        className="relative grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-full"
        style={{ backgroundColor: `${citizen.color}33`, color: citizen.color }}
      >
        <UserRound aria-hidden="true" />
        {citizen.avatarUrl && (
          <img
            src={citizen.avatarUrl}
            alt=""
            className="absolute inset-0 h-full w-full object-cover"
            onError={(event) => {
              event.currentTarget.hidden = true;
            }}
          />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <h3 className="break-words font-semibold">{citizen.name}</h3>
        <p className="text-xs text-muted-foreground">
          {citizen.kind === "team"
            ? "Real team member · demo story"
            : citizen.kind === "visitor"
              ? "Session visitor"
              : "Demo citizen"}
        </p>
        <p className="mt-2 text-sm" role="status">
          {citizen.activity}
        </p>
        <p className="mt-1 break-words text-xs text-muted-foreground">
          Destination: {citizen.destination} · Tap again or press Esc to stop following.
        </p>
      </div>
      <Button
        variant="ghost"
        className="h-11 w-11 shrink-0"
        size="icon"
        aria-label="Stop following citizen"
        onClick={onRelease}
      >
        <X />
      </Button>
    </section>
  );
}

export function CitizenPicker({
  definitions,
  selectedId,
  onPick,
  onRide,
  onAdd,
  visitorsCount,
  enabled,
  onEnable,
}: {
  definitions: CitizenDefinition[];
  selectedId: string | null;
  onPick: (citizen: CitizenInfo) => void;
  onRide: () => void;
  onAdd: (citizen: VisitorCitizen) => void;
  visitorsCount: number;
  enabled: boolean;
  onEnable: (enabled: boolean) => void;
}) {
  const [name, setName] = useState("");
  const [colorIndex, setColorIndex] = useState(0);
  const [hat, setHat] = useState(true);
  const [error, setError] = useState<string | null>(null);
  return (
    <details className="min-w-0 rounded-xl border border-border bg-card p-3">
      <summary className="min-h-11 cursor-pointer py-2 font-semibold">
        <Footprints className="mr-2 inline-block h-4 w-4" />
        Citizens · {enabled ? definitions.length : "off"}
      </summary>
      <div className="mt-2 space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(event) => onEnable(event.target.checked)}
            />
            Citizens on
          </label>
          <Button
            variant="outline"
            className="min-h-11"
            disabled={!enabled || !definitions.length}
            onClick={onRide}
          >
            Follow cam · short ride
          </Button>
          <label className="min-w-0 flex-1 text-sm">
            <span className="sr-only">Follow a citizen</span>
            <select
              aria-label="Follow a citizen"
              value={selectedId ?? ""}
              disabled={!enabled}
              onChange={(event) => {
                const citizen = definitions.find((item) => item.id === event.target.value);
                if (citizen)
                  onPick({
                    ...citizen,
                    destination: "the plaza",
                    activity: "Joining this citizen’s story…",
                  });
              }}
              className="h-11 w-full min-w-40 rounded-md border border-input bg-background px-3"
            >
              <option value="">Choose a builder or neighbor…</option>
              {definitions.map((citizen) => (
                <option key={citizen.id} value={citizen.id}>
                  {citizen.name}
                  {citizen.kind === "team" ? " · GitHub" : citizen.kind === "demo" ? " · demo" : ""}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          Boxes carry changes to project parts. Buddy checkers take review routes. Pink bugs are
          demo stories, not confirmed defects. More reviewers and busier simulations bring more
          neighbors outside.
        </p>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const clean = sanitizeCitizenName(name);
            if (!clean) {
              setError("Give your citizen a name (up to 24 characters).");
              return;
            }
            if (visitorsCount >= 10) {
              setError("This session already has ten visitors.");
              return;
            }
            onAdd({ id: `visitor:${crypto.randomUUID()}`, name: clean, colorIndex, hat });
            setName("");
            setError(null);
            onEnable(true);
          }}
          className="flex flex-wrap items-end gap-3 border-t border-border pt-4"
        >
          <label className="min-w-0 flex-1 text-sm">
            Add your own citizen
            <input
              aria-label="Visitor citizen name"
              maxLength={40}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Name · up to 24 characters"
              className="mt-1 h-11 w-full rounded-md border border-input bg-background px-3"
            />
          </label>
          <label className="text-sm">
            Color
            <select
              aria-label="Visitor citizen color"
              value={colorIndex}
              onChange={(event) => setColorIndex(Number(event.target.value))}
              className="mt-1 block h-11 rounded-md border border-input bg-background px-3"
            >
              {["Sky", "Violet", "Mint", "Gold", "Rose", "Orange", "Ice", "Orchid"].map(
                (label, index) => (
                  <option key={label} value={index}>
                    {label}
                  </option>
                ),
              )}
            </select>
          </label>
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={hat}
              onChange={(event) => setHat(event.target.checked)}
            />
            Hat
          </label>
          <Button type="submit" className="min-h-11" disabled={visitorsCount >= 10}>
            Join the city ({visitorsCount}/10)
          </Button>
          <span
            className="h-4 w-4 shrink-0 rounded-full"
            style={{ backgroundColor: CITIZEN_COLORS[colorIndex] ?? CITIZEN_COLORS[0] }}
            aria-hidden="true"
          />
        </form>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <p className="text-xs text-muted-foreground">
          Visitor names stay in this tab’s memory and disappear when it reloads. Citizens tell
          stories; they do not score people.
        </p>
      </div>
    </details>
  );
}
