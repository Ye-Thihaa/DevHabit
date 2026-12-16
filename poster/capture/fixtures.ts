import { getFunctionName } from "convex/server";
import type { FunctionReference } from "convex/server";

// This adapter is aliased ONLY inside the standalone capture Vite server.
// The application, its auth, queries, and backend never import it.
const calendar = Array.from({ length: 90 }, (_, index) => {
  const date = new Date(Date.UTC(2026, 8, 14 + index)).toISOString().slice(0, 10);
  return {
    date,
    logged: index > 74 || index % 8 !== 0,
    codingHours: Math.round((3 + Math.sin(index * 0.7) * 1.3 + (index % 3) * 0.4) * 10) / 10,
  };
});
export const captureRows = calendar.map((day, i) => ({
  ...day,
  codingHours: day.codingHours,
  sleepHours: 7 + Math.sin(i * 0.2) * 0.7,
  commits: Math.round(4 + Math.sin(i * 0.3) * 2 + (i % 3)),
  pullRequestsOpened: i % 4,
  reviews: (i * 3) % 7,
  isSeeded: true,
}));
export function useQuery(query: FunctionReference<"query">): unknown {
  switch (getFunctionName(query)) {
    case "analytics:getDataset":
      return captureRows;
    case "analytics:getRollingAverages":
      return captureRows.map((row) => ({
        date: row.date,
        averages: {
          codingHours: row.codingHours,
          sleepHours: row.sleepHours,
          commits: row.commits,
          pullRequestsOpened: row.pullRequestsOpened,
          reviews: row.reviews,
        },
      }));
    case "streaks:getLoggingStreak":
      return {
        current: 14,
        longest: 21,
        today: calendar.at(-1)!.date,
        loggedToday: true,
        calendarDays: 90,
        daysLoggedInWindow: calendar.filter((day) => day.logged).length,
        calendar,
      };
    default:
      throw new Error(`Poster capture has no fixture for ${getFunctionName(query)}`);
  }
}
