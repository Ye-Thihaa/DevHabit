// Only the configured site can receive ordinary redirects or invitation links.
// Explicit preview origins may receive a same-origin popup callback only.
function origin(value: string): string {
  const url = new URL(value);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (
    (url.protocol !== "https:" && !(local && url.protocol === "http:")) ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  )
    throw new Error("Expected an HTTPS site origin or local development origin");
  return url.origin;
}

export function siteOrigin(): string {
  return origin(process.env.SITE_URL ?? "");
}

export function authRedirect(redirectTo: string): string {
  const site = siteOrigin();
  const target = new URL(redirectTo, site);
  if (["https:", "http:"].includes(target.protocol) && !target.username && !target.password) {
    if (target.origin === site) return target.href;
    const popup = target.pathname === "/auth/callback" || target.pathname === "/auth/callback/";
    if (popup && !target.search && !target.hash) {
      const allowed = (process.env.AUTH_PREVIEW_ORIGINS ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      if (allowed.some((value) => origin(value) === target.origin)) return target.href;
    }
  }
  throw new Error("Invalid sign-in redirect");
}
