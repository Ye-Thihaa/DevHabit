import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isH3SwallowedErrorBody(body)) return response;

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function isH3SwallowedErrorBody(body: string): boolean {
  try {
    const payload = JSON.parse(body) as { unhandled?: unknown; message?: unknown };
    return payload.unhandled === true && payload.message === "HTTPError";
  } catch {
    return false;
  }
}

function renderOAuthPopupCallback(requestUrl: URL): Response {
  const code = requestUrl.searchParams.get("code");
  const error =
    requestUrl.searchParams.get("error_description") ?? requestUrl.searchParams.get("error");

  const payload = code
    ? { type: "OAUTH_AUTH_SUCCESS", code }
    : { type: "OAUTH_AUTH_ERROR", error: error || "Missing authorization code." };

  // Escape `<` so no query string can break out of the inline script tag.
  const serializedPayload = JSON.stringify(payload).replace(/</g, "\\u003c");
  const fallbackTarget = code ? `/dashboard?code=${encodeURIComponent(code)}` : "/login";
  const serializedFallback = JSON.stringify(fallbackTarget).replace(/</g, "\\u003c");
  const heading = code ? "Signed in to devhabit" : "Sign-in did not complete";
  const body = code
    ? "Authentication succeeded. You can close this window if it does not close automatically."
    : "Please return to the app window and try again.";

  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${heading}</title>
    <style>
      body {
        margin: 0;
        min-height: 100vh;
        display: grid;
        place-items: center;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        background: #090c12;
        color: #f3f5f8;
      }
      main {
        max-width: 24rem;
        padding: 1.5rem;
        text-align: center;
      }
      h1 {
        margin: 0 0 0.5rem;
        font-size: 1rem;
        font-weight: 600;
      }
      p {
        margin: 0;
        font-size: 0.875rem;
        color: #9aa3b2;
        line-height: 1.5;
      }
    </style>
  </head>
  <body>
    <main>
      <h1>${heading}</h1>
      <p>${body}</p>
    </main>
    <script>
      (function () {
        var payload = ${serializedPayload};
        var fallback = ${serializedFallback};
        if (window.opener && !window.opener.closed) {
          try {
            window.opener.postMessage(payload, window.location.origin);
          } catch (e) {}
          window.close();
        } else {
          window.location.replace(fallback);
        }
      })();
    </script>
  </body>
</html>`;

  return new Response(html, {
    status: 200,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    try {
      const url = new URL(request.url);
      // Convex falls back to SITE_URL when the OAuth return cookie is missing.
      // Let the login route finish that exchange before showing the dashboard.
      const code = url.searchParams.get("code");
      if (request.method === "GET" && url.pathname === "/" && code) {
        return new Response(null, {
          status: 302,
          headers: {
            location: `/login?github=return&code=${encodeURIComponent(code)}`,
            "cache-control": "no-store",
          },
        });
      }
      if (
        request.method === "GET" &&
        (url.pathname === "/auth/callback" || url.pathname === "/auth/callback/")
      ) {
        return renderOAuthPopupCallback(url);
      }

      const handler = await getServerEntry();
      const response = await handler.fetch(request, env, ctx);
      return await normalizeCatastrophicSsrResponse(response);
    } catch (error) {
      console.error(error);
      return new Response(renderErrorPage(), {
        status: 500,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }
  },
};
