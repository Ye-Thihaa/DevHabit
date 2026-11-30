import "@tanstack/react-start/server-only";
import { ConvexHttpClient } from "convex/browser";
import { api } from "@convex/_generated/api";
import { issueInputSchema } from "@/components/code-city/issueTypes";
import type { IssueResult } from "@/components/code-city/issueTypes";
import { getTeam } from "./team.server";

const recent = new Map<string, { time: number; result: IssueResult }>();
const busy = new Set<string>();
let demoNumber = 123;
export const demoIssuesEnabled = () => process.env.DEMO_ISSUES !== "false";
const fail = (message: string, status: number) =>
  Response.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
export async function createIssue(request: Request): Promise<Response> {
  const origin = request.headers.get("origin");
  if (origin !== new URL(request.url).origin)
    return fail("Open this form from the DevHabit site.", 403);
  if (!request.headers.get("content-type")?.includes("application/json"))
    return fail("JSON input is required.", 415);
  if (Number(request.headers.get("content-length") ?? 0) > 16000)
    return fail("The issue is too long.", 413);
  let raw: unknown;
  try {
    const text = await request.text();
    if (text.length > 16000) return fail("The issue is too long.", 413);
    raw = JSON.parse(text);
  } catch {
    return fail("Invalid JSON.", 400);
  }
  const parsed = issueInputSchema.safeParse(raw);
  if (!parsed.success)
    return fail(
      "Provide a title (5–200 characters), description (10–8000), and a valid assignee.",
      400,
    );
  const input = parsed.data;
  const team = await getTeam();
  if (
    input.assignee &&
    !team.members.some((member) => !member.isDemo && member.login === input.assignee)
  )
    return fail("Choose a real repository member, or leave unassigned.", 400);
  if (demoIssuesEnabled())
    return Response.json(
      {
        demo: true,
        number: demoNumber++,
        url: null,
        assignee: input.assignee,
      } satisfies IssueResult,
      { headers: { "Cache-Control": "no-store" } },
    );
  if (!input.confirmReal)
    return fail("Explicit confirmation is required for a real GitHub issue.", 409);
  const token = request.headers.get("authorization")?.replace(/^Bearer /, "");
  const url = process.env.VITE_CONVEX_URL;
  if (!token || !url) return fail("Sign in with an authorized account to create real issues.", 401);
  let userId: string;
  try {
    const client = new ConvexHttpClient(url);
    client.setAuth(token);
    const user = await client.query(api.users.getCurrentUser, {});
    if (!user) return fail("Sign in again.", 401);
    userId = String(user._id);
  } catch {
    return fail("The session could not be verified. Sign in again.", 401);
  }
  const allowed = (process.env.ISSUE_WRITER_IDS ?? "").split(",").map((id) => id.trim());
  if (!allowed.includes(userId))
    return fail("This account is not enabled for real issue creation.", 403);
  const repo = process.env.GITHUB_REPO ?? "";
  const githubToken = process.env.GITHUB_TOKEN;
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo) || !githubToken)
    return fail("GitHub issue creation is not configured on the server.", 503);
  const now = Date.now();
  for (const [key, value] of recent) if (now - value.time > 600000) recent.delete(key);
  const key = `${userId}:${input.requestId}`;
  const previous = recent.get(key);
  if (previous) return Response.json(previous.result);
  if (
    busy.has(userId) ||
    [...recent.keys()].some(
      (id) => id.startsWith(`${userId}:`) && now - (recent.get(id)?.time ?? 0) < 30000,
    )
  )
    return fail("Wait 30 seconds before creating another issue.", 429);
  busy.add(userId);
  try {
    const response = await fetch(`https://api.github.com/repos/${repo}/issues`, {
      method: "POST",
      signal: AbortSignal.timeout(10000),
      headers: {
        Authorization: `Bearer ${githubToken}`,
        Accept: "application/vnd.github+json",
        "Content-Type": "application/json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "DevHabit-Issues",
      },
      body: JSON.stringify({
        title: input.title,
        body: input.body,
        assignees: input.assignee ? [input.assignee] : [],
      }),
    });
    if (!response.ok)
      return fail(
        response.status === 403 || response.status === 429
          ? "GitHub denied access or reached a rate limit. Try later."
          : response.status === 422
            ? "GitHub rejected the title or assignee. Choose Unassigned and retry."
            : "GitHub could not create the issue.",
        response.status === 429 ? 429 : 502,
      );
    const payload: unknown = await response.json();
    if (
      !payload ||
      typeof payload !== "object" ||
      !("number" in payload) ||
      !("html_url" in payload) ||
      typeof payload.number !== "number" ||
      typeof payload.html_url !== "string" ||
      !payload.html_url.startsWith(`https://github.com/${repo}/issues/`)
    )
      return fail(
        "GitHub returned an unexpected response. Check the repository before retrying.",
        502,
      );
    const result: IssueResult = {
      demo: false,
      number: payload.number,
      url: payload.html_url,
      assignee: input.assignee,
    };
    recent.set(key, { time: now, result });
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return fail(
      "GitHub did not respond. Check the repository before retrying to avoid duplicate issues.",
      502,
    );
  } finally {
    busy.delete(userId);
  }
}
