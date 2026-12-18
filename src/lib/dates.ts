import { format } from "date-fns";

// Pick today on the same calendar as Daily Log. Once we have a plain
// date, shift whole days independently of daylight-saving transitions.
export function todayStr(): string {
  return format(new Date(), "yyyy-MM-dd");
}

export function daysAgoStr(days: number): string {
  return shiftDateStr(todayStr(), -days);
}

export function shiftDateStr(dateStr: string, days: number): string {
  const d = new Date(dateStr + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
