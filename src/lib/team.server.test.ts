// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("@tanstack/react-start/server-only", () => ({}));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});
describe("team endpoint provider", () => {
  it("returns editable real identities without an environment configuration", async () => {
    vi.stubEnv("GITHUB_REPO", "");
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    const { getTeam } = await import("./team.server");
    const result = await getTeam();
    expect(result.source).toBe("local");
    expect(result.members[0]?.login).toBe("Ye-Thihaa");
    expect(result.members.map((person) => person.displayName)).toEqual([
      "Ye Thihaa",
      "Khant Lin Htoo",
      "Thin Thu Win Aung",
      "Thuriya Ye Naing",
      "May Thu Zar Khin",
    ]);
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("handles GitHub rate limits without returning credentials", async () => {
    vi.stubEnv("GITHUB_REPO", "owner/repo");
    vi.stubEnv("GITHUB_TOKEN", "test-secret");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("rate limited", { status: 403 })),
    );
    const { getTeam } = await import("./team.server");
    const result = await getTeam();
    expect(result.source).toBe("local");
    expect(JSON.stringify(result)).not.toContain("test-secret");
  });
  it("keeps exactly five configured builders even when GitHub returns extra accounts", async () => {
    vi.stubEnv("GITHUB_REPO", "owner/repo");
    vi.stubEnv("GITHUB_TOKEN", "test-secret");
    const fetcher = vi.fn(async (url: string) =>
      Response.json(
        url.includes("/users/")
          ? {
              name: "Different GitHub display name",
              avatar_url: "https://avatars.githubusercontent.com/test",
            }
          : [
              {
                login: "Ye-Thihaa",
                type: "User",
                contributions: url.includes("contributors") ? 12 : 0,
              },
              { login: "YeThihaaH", type: "User", contributions: 5 },
              { login: "unrelated-contributor", type: "User", contributions: 50 },
            ],
      ),
    );
    vi.stubGlobal("fetch", fetcher);
    const { getTeam } = await import("./team.server");
    const result = await getTeam();
    expect(result.source).toBe("github");
    expect(result.members).toHaveLength(5);
    expect(result.members[0]).toMatchObject({ displayName: "Ye Thihaa", contributions: 12 });
    expect(result.members.map((person) => person.login)).toEqual([
      "Ye-Thihaa",
      "Khant919",
      "thinthu",
      "theYE-8266-viren-Nai",
      "M-T-K0",
    ]);
    const calls = fetcher.mock.calls.length;
    await getTeam();
    expect(fetcher).toHaveBeenCalledTimes(calls);
  });
});
