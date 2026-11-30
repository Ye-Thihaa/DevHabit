// One place for outbound email, mirroring lib/llm.js's shape: a single
// `sendEmail` call, a plain `fetch` to the provider's REST API (no SDK, same
// convention as github.js/leetcode.js/wakatime.js), and a documented
// no-key fallback rather than a hard failure — team invites need to be
// testable on a deployment that hasn't configured RESEND_API_KEY yet.

const RESEND_URL = "https://api.resend.com/emails";

// Sends via Resend. Returns { sent: true } on success, or { sent: false }
// when no RESEND_API_KEY is configured — callers use that to fall back to
// surfacing the link/code directly instead of pretending an email went out.
export async function sendEmail({ to, subject, html }) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    return { sent: false, reason: "RESEND_API_KEY not set on this deployment" };
  }

  const from = process.env.RESEND_FROM_ADDRESS || "DevHabit <onboarding@resend.dev>";

  let response;
  try {
    response = await fetch(RESEND_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ from, to, subject, html }),
    });
  } catch (err) {
    return { sent: false, reason: `Network error reaching Resend (${err.message})` };
  }

  if (!response.ok) {
    const text = await response.text();
    return { sent: false, reason: `Resend error (${response.status}): ${text.slice(0, 300)}` };
  }

  return { sent: true };
}
