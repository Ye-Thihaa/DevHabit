// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("@tanstack/react-start/server-only", () => ({}));
vi.mock("./team.server", () => ({
  getTeam: async () => ({ members: [{ login: "builder", isDemo: false }], source: "github" }),
}));
vi.mock("convex/browser", () => ({
  ConvexHttpClient: class {
    setAuth() {}
    async query() {
      return { _id: "authorized-user" };
    }
  },
}));
const input = {
  title: "Inspect Auth hotspot",
  body: "Demo observations, not a confirmed bug.",
  assignee: "builder",
  confirmReal: false,
  requestId: "8cb133d0-3266-4b9a-8987-7c5d1ee1c71b",
};
const request = (body: unknown = input, origin = "https://devhabit.test") =>
  new Request("https://devhabit.test/api/issues", {
    method: "POST",
    headers: {
      origin,
      "Content-Type": "application/json",
      Authorization: "Bearer session-for-test",
    },
    body: JSON.stringify(body),
  });
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.resetModules();
});
describe("issue creation boundary", () => {
  it("defaults to demo and never calls GitHub", async () => {
    vi.stubEnv("DEMO_ISSUES", "");
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    const { createIssue } = await import("./issues.server");
    const response = await createIssue(request());
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ demo: true, url: null });
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("rejects cross-origin, invalid, and fictional-assignee submissions", async () => {
    const { createIssue } = await import("./issues.server");
    expect((await createIssue(request(input, "https://other.test"))).status).toBe(403);
    expect((await createIssue(request({ ...input, title: "x" }))).status).toBe(400);
    expect((await createIssue(request({ ...input, assignee: "demo-nova" }))).status).toBe(400);
  });
  it("requires an explicit confirmation before any live call", async () => {
    vi.stubEnv("DEMO_ISSUES", "false");
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    const { createIssue } = await import("./issues.server");
    expect((await createIssue(request())).status).toBe(409);
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("blocks signed-in users outside the live writer allowlist", async () => {
    vi.stubEnv("DEMO_ISSUES", "false");
    vi.stubEnv("VITE_CONVEX_URL", "https://example.convex.cloud");
    vi.stubEnv("ISSUE_WRITER_IDS", "someone-else");
    const { createIssue } = await import("./issues.server");
    expect((await createIssue(request({ ...input, confirmReal: true }))).status).toBe(403);
  });
  it("deduplicates confirmed live requests and keeps the server token out of responses", async () => {
    vi.stubEnv("DEMO_ISSUES", "false");
    vi.stubEnv("VITE_CONVEX_URL", "https://example.convex.cloud");
    vi.stubEnv("ISSUE_WRITER_IDS", "authorized-user");
    vi.stubEnv("GITHUB_REPO", "owner/repo");
    vi.stubEnv("GITHUB_TOKEN", "server-secret");
    const fetcher = vi
      .fn()
      .mockResolvedValue(
        Response.json({ number: 45, html_url: "https://github.com/owner/repo/issues/45" }),
      );
    vi.stubGlobal("fetch", fetcher);
    const { createIssue } = await import("./issues.server");
    const first = await createIssue(request({ ...input, confirmReal: true }));
    expect(first.status).toBe(200);
    expect(JSON.stringify(await first.json())).not.toContain("server-secret");
    expect((await createIssue(request({ ...input, confirmReal: true }))).status).toBe(200);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
