import { describe, expect, it } from "vitest";
import type { Id } from "@convex/_generated/dataModel";
import {
  CHECK_IN_STALE_MS,
  isCheckInOutdated,
  summarizeCheckIns,
  type TeamCheckIn,
  type TeamUpdates,
} from "./team-check-ins";
const now = Date.UTC(2026, 11, 12, 12);
const entry = (values: Partial<TeamCheckIn> = {}): TeamCheckIn => ({
  userId: "member" as Id<"users">,
  name: "Builder",
  image: null,
  workingOn: "Tests",
  blockedBy: "",
  needHelp: "",
  updatedAt: now - 1000,
  isOwn: false,
  ...values,
});
const updates = (entries: TeamCheckIn[]): TeamUpdates => ({
  teamName: "Project",
  memberCount: 5,
  entries,
});
describe("shared updates in the weekly brief", () => {
  it("counts only current, explicitly reported requests and counts a person once for requests", () => {
    const result = summarizeCheckIns(
      updates([
        entry({ blockedBy: "Credentials", needHelp: "Testing" }),
        entry({ needHelp: "Review" }),
        entry({ blockedBy: "Old blocker", updatedAt: now - CHECK_IN_STALE_MS }),
      ]),
      now,
    );
    expect(result).toMatchObject({ blockers: 1, helpRequests: 2, requests: 2, outdated: 1 });
    expect(result.text).toContain("2 of 5 teammates");
    expect(result.next).toContain("who can help");
  });
  it("does not interpret missing or stale updates as nobody needing help", () => {
    for (const entries of [[], [entry({ blockedBy: "Old", updatedAt: now - CHECK_IN_STALE_MS })]]) {
      const result = summarizeCheckIns(updates(entries), now);
      expect(result.requests).toBe(0);
      expect(result.text).toContain("does not mean nobody needs help");
      expect(result.next).toContain("Share a short check-in");
    }
  });
  it("marks updates outdated at seven days without treating a fresh update as stale", () => {
    expect(isCheckInOutdated(entry({ updatedAt: now - CHECK_IN_STALE_MS }), now)).toBe(true);
    expect(isCheckInOutdated(entry({ updatedAt: now - CHECK_IN_STALE_MS + 1 }), now)).toBe(false);
    expect(isCheckInOutdated(entry({ updatedAt: now + 100 }), now)).toBe(false);
    expect(summarizeCheckIns(updates([entry()]), now).next).toBeNull();
  });
});
