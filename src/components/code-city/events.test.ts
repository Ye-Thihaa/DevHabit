import { afterEach, describe, expect, it, vi } from "vitest";
import { GitHubWebhookEventSource, SimulatedEventSource } from "./events";
import type { CityEvent } from "./events";
import type { TeamMember } from "./teamTypes";
const member: TeamMember = {
  login: "real-builder",
  displayName: "Real Builder",
  avatarUrl: "",
  profileUrl: "https://github.com/real-builder",
  contributions: 1,
};
afterEach(() => vi.useRealTimers());
describe("city event subscriptions", () => {
  it("uses real identities and known modules, then stops all timers on unsubscribe", () => {
    vi.useFakeTimers();
    const events: CityEvent[] = [];
    const source = new SimulatedEventSource(
      [member, { ...member, login: "demo-character", isDemo: true }],
      [{ id: "auth", name: "Auth" }],
    );
    const stop = source.subscribe(
      (event) => events.push(event),
      () => {},
    );
    vi.advanceTimersByTime(12000);
    expect(events.length).toBeGreaterThanOrEqual(2);
    expect(
      events.every((event) => event.memberLogin === member.login && event.moduleId === "auth"),
    ).toBe(true);
    stop();
    const count = events.length;
    vi.advanceTimersByTime(12000);
    expect(events).toHaveLength(count);
    expect(vi.getTimerCount()).toBe(0);
  });
  it("never pretends the webhook stub is a live connection", () => {
    const listener = vi.fn();
    const status = vi.fn();
    new GitHubWebhookEventSource().subscribe(listener, status)();
    expect(status).toHaveBeenCalledWith("unavailable");
    expect(listener).not.toHaveBeenCalled();
  });
});
