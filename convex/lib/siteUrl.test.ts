import { afterEach, expect, test, vi } from "vitest";
import { authRedirect } from "./siteUrl";

afterEach(() => {
  vi.unstubAllEnvs();
});

test("preserves the login and invitation routes on the configured origin", () => {
  vi.stubEnv("SITE_URL", "http://localhost:8080/");
  for (const path of ["/login?github=return", "/join-team?token=abc", "/auth/callback"]) {
    expect(authRedirect(path)).toBe("http://localhost:8080" + path);
  }
});

test("only exact preview origins can receive popup callbacks", () => {
  vi.stubEnv("SITE_URL", "https://app.example");
  vi.stubEnv("AUTH_PREVIEW_ORIGINS", "https://preview.vercel.app");
  const callback = "https://preview.vercel.app/auth/callback";
  expect(authRedirect(callback)).toBe(callback);
  for (const url of [
    "//other.example",
    "https://other.vercel.app/auth/callback",
    "https://other.run.app/auth/callback",
    "http://localhost:8080/auth/callback",
    "https://preview.vercel.app/login",
    "https://app.example@other.example/",
    "javascript:void(0)",
    "blob:https://app.example/example",
  ]) {
    expect(() => authRedirect(url)).toThrow();
  }
});
