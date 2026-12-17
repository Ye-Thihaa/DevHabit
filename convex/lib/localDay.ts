import { ConvexError } from "convex/values";

// Offset is minutes ahead of UTC, matching users.timezoneOffsetMinutes.
export function validateOffset(minutes: number) {
  if (!Number.isInteger(minutes) || minutes < -720 || minutes > 840)
    throw new ConvexError("Timezone offset out of range");
}

export function localDay(minutes = 0, now = Date.now()): string {
  validateOffset(minutes);
  return new Date(now + minutes * 60000).toISOString().slice(0, 10);
}
