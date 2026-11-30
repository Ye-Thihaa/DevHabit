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
  it("merges identities, enriches names, and caches the result", async () => {
    vi.stubEnv("GITHUB_REPO", "owner/repo");
    vi.stubEnv("GITHUB_TOKEN", "test-secret");
    const fetcher = vi.fn(async (url: string) =>
      Response.json(
        url.includes("/users/")
          ? { name: "Actual name" }
          : [
              {
                login: "builder",
                type: "User",
                contributions: url.includes("contributors") ? 12 : 0,
              },
            ],
      ),
    );
    vi.stubGlobal("fetch", fetcher);
    const { getTeam } = await import("./team.server");
    const result = await getTeam();
    expect(result.source).toBe("github");
    expect(result.members).toHaveLength(1);
    expect(result.members[0]).toMatchObject({ displayName: "Actual name", contributions: 12 });
    const calls = fetcher.mock.calls.length;
    await getTeam();
    expect(fetcher).toHaveBeenCalledTimes(calls);
  });
});
