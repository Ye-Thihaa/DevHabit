import { describe, expect, it } from "vitest";
import {
  connectionPresentation,
  receivedActivity,
  type ConnectionHealth,
} from "./connection-health";
const health = (values: Partial<ConnectionHealth> = {}): ConnectionHealth => ({
  provider: "wakatime",
  configured: true,
  outcome: null,
  checkedAt: null,
  lastSuccessAt: null,
  errorCode: null,
  facts: null,
  ...values,
});
describe("connection health language", () => {
  it("never treats a saved token as checked or connected", () => {
    expect(connectionPresentation(health())).toMatchObject({
      label: "Token saved",
      tone: "neutral",
    });
    expect(connectionPresentation(health({ configured: false }))).toMatchObject({
      label: "Not set up",
      tone: "neutral",
    });
  });
  it("keeps zero, unavailable and small recorded durations distinct", () => {
    const facts = {
      startDate: "2026-12-12",
      endDate: "2026-12-12",
      records: 1,
      unit: "seconds" as const,
      activity: 0,
    };
    expect(connectionPresentation(health({ outcome: "success", facts }))).toMatchObject({
      label: "No activity received",
      tone: "neutral",
    });
    expect(receivedActivity({ ...facts, activity: 89 })).toBe("1m 29s recorded");
    expect(receivedActivity({ ...facts, activity: null, unit: "problems" })).toContain(
      "daily change unavailable",
    );
  });
  it("offers actionable recovery without claiming the plugin is working", () => {
    expect(
      connectionPresentation(health({ outcome: "error", errorCode: "credentials" })),
    ).toMatchObject({ label: "Action needed", action: "settings" });
    expect(connectionPresentation(health({ outcome: "success" })).description).toContain("sync");
    expect(
      connectionPresentation(
        health({
          outcome: "success",
          facts: {
            startDate: "2026-12-12",
            endDate: "2026-12-12",
            records: 1,
            activity: 1,
            unit: "contributions",
            partial: true,
          },
        }),
      ).label,
    ).toBe("Partial data received");
  });
});
