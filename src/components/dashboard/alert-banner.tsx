import { AlertTriangle, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useQuery } from "convex/react";

import { api } from "@convex/_generated/api";

const STORAGE_PREFIX = "devhabit:dismissed-burnout-alert:";

// Dismissal is per-session (sessionStorage) and keyed by date, so a
// dismissal today doesn't silently suppress the same warning if it's still
// true tomorrow. No server-side alert table — this reads the same
// getBurnoutRisk query the Burnout risk card already uses, so there's
// nothing to keep in sync.
export function AlertBanner() {
  const risk = useQuery(api.burnout.getBurnoutRisk);
  const [alertKey, setAlertKey] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    if (risk?.level !== "high") {
      setAlertKey(null);
      setDismissed(true);
      return;
    }
    const today = new Date().toISOString().slice(0, 10);
    const key = `${STORAGE_PREFIX}${today}`;
    setAlertKey(key);
    setDismissed(window.sessionStorage.getItem(key) === "1");
  }, [risk?.level]);

  if (!alertKey || dismissed) return null;

  return (
    <div
      role="alert"
      className="animate-content-in flex items-start gap-3 rounded-xl border border-destructive/40 bg-destructive/10 p-4"
    >
      <AlertTriangle className="mt-0.5 size-5 shrink-0 text-destructive" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-destructive">
          Your burnout risk is high right now ({risk?.score}/100).
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          See the Burnout risk card on the Overview tab for which signals are driving it.
        </p>
      </div>
      <button
        type="button"
        aria-label="Dismiss"
        className="shrink-0 cursor-pointer rounded-md p-1 text-muted-foreground transition-colors duration-150 hover:bg-destructive/10 hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        onClick={() => {
          window.sessionStorage.setItem(alertKey, "1");
          setDismissed(true);
        }}
      >
        <X className="size-4" />
      </button>
    </div>
  );
}
