// Read-only browser checks against the existing, isolated UI audit fixture server.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";

await mkdir("ui-audit", { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true });
const base = "http://127.0.0.1:8192/ui-audit/harness/dashboard";
const report = [];
try {
  for (const [width, height] of [
    [1920, 1080],
    [1366, 768],
    [375, 812],
  ]) {
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: "reduce" });
    await page.addInitScript(() => localStorage.setItem("devhabit:sidebar-collapsed", "0"));
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    await page.goto(base, { waitUntil: "networkidle" });
    await page.getByRole("heading", { name: "Weekly team brief", exact: true }).waitFor();
    assert.equal(await page.getByRole("heading", { name: "Home", exact: true }).count(), 1);
    assert.equal(await page.getByRole("heading", { name: "Burnout risk", exact: true }).count(), 0);
    assert.equal(await page.locator(".analytics-kpi").count(), 0);
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
      false,
    );
    await page.screenshot({ path: `ui-audit/simple-home-team-${width}x${height}.png` });
    await page.getByRole("link", { name: "View supporting numbers" }).click();
    assert.equal(await page.locator("#weekly-source").getAttribute("open"), "");
    assert.equal(await page.locator("#weekly-source tbody tr").count(), 7);
    await page.locator("#home-scope").selectOption("personal");
    await page.getByRole("heading", { name: "Your weekly brief", exact: true }).waitFor();
    assert.match(await page.locator(".app-content-scroll").innerText(), /Your activity/);
    await page.locator(".app-content-scroll").evaluate((el) => {
      el.scrollTop = 0;
    });
    if (width < 1024) await page.getByRole("button", { name: "Open menu", exact: true }).click();
    const advanced = page.getByRole("button", { name: "Advanced analysis", exact: true });
    assert.equal(await advanced.getAttribute("aria-expanded"), "false");
    await advanced.focus();
    await page.keyboard.press("Enter");
    assert.equal(await advanced.getAttribute("aria-expanded"), "true");
    for (const name of [
      "Personal overview",
      "Developer profile",
      "Analytics",
      "Code City",
      "Sync",
      "Daily log",
      "What's measured",
    ]) {
      assert.equal(await page.getByRole("link", { name, exact: true }).count(), 1);
    }
    await page.getByRole("link", { name: "Analytics", exact: true }).click();
    await page.getByRole("heading", { name: "Activity over time", exact: true }).waitFor();
    assert.equal(await page.getByRole("button", { name: "Export CSV", exact: true }).count(), 1);
    assert.equal(await page.getByRole("radio", { name: "7d", exact: true }).count(), 1);
    await page.goto(`${base}?view=overview`, { waitUntil: "networkidle" });
    await page.getByRole("heading", { name: "Weekly AI summary", exact: true }).waitFor();
    await page.goto(`${base}?view=profile`, { waitUntil: "networkidle" });
    await page.getByRole("heading", { name: "Developer profile", exact: true }).waitFor();
    await page.goto(`${base}?view=sync`, { waitUntil: "networkidle" });
    await page.getByRole("heading", { name: "Sync", exact: true }).waitFor();
    assert.ok((await page.locator("main").innerText()).includes("WakaTime"));
    report.push({
      width,
      height,
      home: true,
      teamToPersonal: true,
      sourceTable: true,
      advancedKeyboardToggle: true,
      legacyViews: true,
      errors,
    });
    assert.deepEqual(errors, []);
    await page.close();
  }
  const page = await browser.newPage({
    viewport: { width: 1366, height: 900 },
    reducedMotion: "reduce",
  });
  for (const fixture of ["empty", "loading", "partial", "seeded", "zero", "personal"]) {
    await page.goto(`${base}?fixture=${fixture}`, { waitUntil: "networkidle" });
    if (fixture === "loading")
      await page.getByRole("status", { name: "Loading weekly activity" }).waitFor();
    else {
      await page
        .getByRole("heading", {
          name: ["personal", "empty"].includes(fixture) ? "Your weekly brief" : "Weekly team brief",
          exact: true,
        })
        .waitFor();
      const content = await page.locator("main").innerText();
      if (fixture === "empty") assert.match(content, /does not mean no work happened/);
      if (fixture === "seeded") assert.match(content, /Demo data included/);
      if (fixture === "partial") assert.match(content, /partial view/);
      if (fixture === "zero")
        assert.match(content, /0 commits, 0 pull requests opened and 0 reviews/);
    }
    await page.screenshot({ path: `ui-audit/simple-home-${fixture}.png` });
    report.push({ fixture, passed: true });
  }
  await page.goto("http://localhost:8080/dashboard", { waitUntil: "networkidle" });
  await page.waitForURL("**/login");
  report.push({ liveUnauthenticatedGuard: true });
  await writeFile("ui-audit/simple-home-browser-report.json", JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
} finally {
  await browser.close();
}
