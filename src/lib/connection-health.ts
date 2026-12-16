import type { ConnectionHealth, ConnectionProvider } from "../../convex/connections";
import { formatCodingDuration } from "./time";
export type { ConnectionHealth, ConnectionProvider };
export const CONNECTION_NAMES: Record<ConnectionProvider, string> = {
  github: "GitHub",
  wakatime: "WakaTime",
  leetcode: "LeetCode",
};

export function connectionPresentation(health: ConnectionHealth) {
  const name = CONNECTION_NAMES[health.provider];
  if (!health.configured)
    return {
      label: "Not set up",
      tone: "neutral",
      description: `Add your ${health.provider === "wakatime" ? "personal WakaTime OAuth token" : `${name} username`} to start syncing.`,
      action: "settings",
    } as const;
  if (health.outcome === null)
    return {
      label: health.provider === "wakatime" ? "Token saved" : "Username saved",
      tone: "neutral",
      description: "Saved details have not been checked by a sync yet.",
      action: "sync",
    } as const;
  if (health.outcome === "error") {
    const descriptions = {
      credentials:
        health.provider === "wakatime"
          ? "WakaTime rejected the saved OAuth token. Replace it, then sync again."
          : "The service rejected the sync credentials. Ask the project manager to check access, then retry.",
      access:
        health.provider === "wakatime"
          ? "WakaTime denied access. This app needs a personal OAuth token; your editor uses a separate API key."
          : `The ${name} profile or data could not be accessed. Check the username and access permissions.`,
      network: `${name} could not be reached. Your existing data is kept; try syncing again.`,
      setup: `${name} sync needs setup. Check your saved details and the deployment's access settings.`,
      provider: `${name} could not complete the latest sync. Your existing data is kept; try again.`,
    };
    return {
      label: "Action needed",
      tone: "error",
      description: descriptions[health.errorCode ?? "provider"],
      action:
        health.provider === "wakatime" && ["credentials", "access"].includes(health.errorCode ?? "")
          ? "settings"
          : "sync",
    } as const;
  }
  if (health.facts?.partial)
    return {
      label: "Partial data received",
      tone: "neutral",
      description:
        "The latest sync reached its data limit. Use a shorter range for the remaining details.",
      action: "sync",
    } as const;
  if (health.facts?.activity === 0)
    return {
      label: "No activity received",
      tone: "neutral",
      description:
        health.provider === "wakatime"
          ? "The sync succeeded, but WakaTime returned no active coding time in this range. Check your editor's tracking setup."
          : `The sync succeeded, but ${name} returned no activity for this range. This does not prove no work happened.`,
      action: health.provider === "wakatime" ? "tracking" : "sync",
    } as const;
  return {
    label: "Last sync successful",
    tone: "success",
    description:
      health.provider === "leetcode" && health.facts?.activity === null
        ? "Profile snapshot received. Consecutive-day snapshots are needed before a daily change can be shown."
        : health.provider === "wakatime"
          ? "The service returned data for this sync. Editor tracking is checked separately."
          : "The service returned data for the synced range below.",
    action: "sync",
  } as const;
}

export function receivedActivity(facts: ConnectionHealth["facts"]): string {
  if (!facts) return "Not checked yet";
  if (facts.records === 0) return "No records received";
  if (facts.activity === null)
    return `${facts.records} snapshot${facts.records === 1 ? "" : "s"}; daily change unavailable`;
  if (facts.unit === "seconds") return `${formatCodingDuration(facts.activity / 3600)} recorded`;
  return `${facts.activity.toLocaleString()} ${facts.unit === "problems" ? "problems since the previous snapshot" : "contribution events"}`;
}

export function connectionTimestamp(value: number | null): string {
  return value === null
    ? "Not checked yet"
    : `${new Date(value).toISOString().replace("T", " ").slice(0, 16)} UTC`;
}
