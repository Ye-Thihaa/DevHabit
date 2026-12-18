import { chromium } from "playwright";
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";

const browser = await chromium.launch({ channel: "chrome", headless: true });
const checks = [];
const errors = [];
const base = "http://127.0.0.1:8192/ui-audit/harness/dashboard";
const page = await browser.newPage({
  viewport: { width: 1920, height: 1080 },
  reducedMotion: "reduce",
});
page.on("pageerror", (error) => errors.push(error.message));
page.on("console", (message) => {
  if (message.type() === "error") errors.push(message.text());
});
await page.goto(`${base}?view=analytics`, { waitUntil: "networkidle" });
await page.getByRole("heading", { name: "Activity over time", exact: true }).waitFor();
const flags = page.getByRole("button", { name: "Flagged values (6)" });
assert.equal(await flags.getAttribute("aria-expanded"), "false");
await flags.focus();
await page.keyboard.press("Enter");
assert.equal(await flags.getAttribute("aria-expanded"), "true");
const table = page.getByRole("table", { name: "Flagged values, newest date first" });
assert.equal(await table.locator("tbody tr").count(), 6);
const dates = await table.locator("tbody tr td:first-child").allTextContents();
assert.deepEqual(dates, [...dates].sort().reverse());
checks.push(
  "Flagged table: collapsed initially; keyboard Enter expands; all six rows sorted newest first.",
);
await page.screenshot({ path: "ui-audit/after-flagged-table-1920x1080.png" });
await flags.click();
await page.getByRole("button", { name: "Explain coverage for Commits", exact: true }).focus();
await page.getByRole("tooltip").waitFor();
await page.waitForTimeout(650);
assert.ok(await page.getByRole("tooltip").isVisible(), "Tooltip survives focus scrolling");
assert.match(await page.getByRole("tooltip").innerText(), /calendar days.*coverage/);
await page.keyboard.press("Escape");
await page.getByRole("tooltip").waitFor({ state: "hidden" });
checks.push(
  "Coverage info opens for keyboard focus, with calendar-day denominator and zero/missing explanation.",
);
await page.locator("#metric-coverage-title").scrollIntoViewIfNeeded();
await page.screenshot({ path: "ui-audit/after-metric-groups-1920x1080.png" });
const headerTop = await page.locator("header").evaluate((el) => el.getBoundingClientRect().top);
const asideTop = await page.locator("aside").evaluate((el) => el.getBoundingClientRect().top);
await page.locator(".app-content-scroll").evaluate((el) => {
  el.scrollTop = el.scrollHeight;
});
assert.equal(await page.evaluate(() => scrollY), 0);
assert.equal(
  await page.locator("header").evaluate((el) => el.getBoundingClientRect().top),
  headerTop,
);
assert.equal(
  await page.locator("aside").evaluate((el) => el.getBoundingClientRect().top),
  asideTop,
);
checks.push("Only content scrolls; header and sidebar positions stay fixed.");
await page.getByRole("radio", { name: "7d", exact: true }).click();
await page.waitForTimeout(200);
assert.equal(
  await page
    .getByRole("meter", { name: "Commits coverage", exact: true })
    .getAttribute("aria-valuetext"),
  "7 of 7 calendar days have a recorded Commits value (100.0%). This measures data coverage, not performance. Zero is recorded data.",
);
await page.keyboard.press("ArrowRight");
assert.equal(
  await page.getByRole("radio", { name: "30d", exact: true }).getAttribute("aria-checked"),
  "true",
);
checks.push(
  "Range controls work by click and arrow keys; metric denominators follow the selected range.",
);
const downloadPromise = page.waitForEvent("download");
await page.getByRole("button", { name: "Export CSV", exact: true }).click();
const download = await downloadPromise;
assert.match(download.suggestedFilename(), /^devhabit-.*\.csv$/);
await download.saveAs("ui-audit/fixture-export.csv");
checks.push("Export CSV downloads successfully (read-only audit fixture data).");

for (const [width, height] of [
  [1920, 1080],
  [1366, 768],
  [375, 812],
]) {
  await page.setViewportSize({ width, height });
  await page.evaluate(() => localStorage.removeItem("devhabit:sidebar-collapsed"));
  await page.goto(`${base}?view=analytics`, { waitUntil: "networkidle" });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  const overflow = await page
    .locator(".app-content-scroll")
    .evaluate((el) => el.scrollWidth > el.clientWidth);
  assert.equal(overflow, false, `Content overflow at ${width}`);
  const cols = await page
    .locator(".analytics-chart-grid")
    .evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(" ").length);
  assert.equal(cols, width <= 1366 ? 1 : 2);
  if (width === 1366) {
    await page.getByRole("button", { name: "Expand sidebar", exact: true }).click();
    await page.waitForTimeout(250);
    assert.equal(Math.round((await page.locator("aside").boundingBox()).width), 248);
    await page.getByRole("button", { name: "Collapse sidebar", exact: true }).click();
    await page.waitForTimeout(250);
    assert.equal(Math.round((await page.locator("aside").boundingBox()).width), 72);
  }
  if (width === 375) {
    await page.getByRole("button", { name: "Open menu" }).click();
    await page.getByRole("dialog").waitFor();
    await page.getByRole("dialog").getByRole("link", { name: "Sync", exact: true }).click();
    await page.getByRole("heading", { name: "Sync", exact: true }).waitFor();
    assert.equal(await page.getByRole("dialog").count(), 0);
    await page.screenshot({ path: "ui-audit/after-sync-mobile-375x812.png" });
    await page.goto(`${base}?view=analytics`, { waitUntil: "networkidle" });
    await page.screenshot({ path: "ui-audit/after-analytics-mobile-375x812.png" });
  }
  const controls = await page
    .locator('[role="radiogroup"] button, button[aria-label="Export CSV"]')
    .evaluateAll((elements) =>
      elements.map((el) => ({
        label: el.textContent || el.getAttribute("aria-label"),
        height: el.getBoundingClientRect().height,
        width: el.getBoundingClientRect().width,
      })),
    );
  assert.ok(controls.every((control) => control.height >= 44 && control.width >= 44));
  checks.push(
    `${width}×${height}: no overflow; correct column count; range/export targets at least 44px.`,
  );
}

await page.setViewportSize({ width: 1366, height: 768 });
for (const fixture of ["empty", "loading"]) {
  await page.goto(`${base}?view=analytics&fixture=${fixture}`, { waitUntil: "networkidle" });
  await page.screenshot({ path: `ui-audit/after-analytics-${fixture}-1366x768.png` });
  if (fixture === "empty")
    assert.ok(
      (await page
        .getByText("No data in this range. Sync a source or add a daily log.", { exact: true })
        .count()) >= 4,
    );
  else assert.ok((await page.locator('[aria-label^="Loading"]').count()) >= 6);
  checks.push(`Analytics ${fixture} state verified.`);
}
await page.goto(`${base}?view=analytics`, { waitUntil: "networkidle" });
assert.equal(await page.getByText("Ingestion log", { exact: true }).count(), 0);
const hrefs = await page
  .locator("nav a")
  .evaluateAll((links) => links.map((link) => link.getAttribute("href")));
for (const href of new Set(hrefs)) {
  const path = href.replace("/ui-audit/harness", "");
  const response = await page.request.get(`http://localhost:8080${path}`);
  assert.ok(response.status() < 400, `Broken app route ${path}: ${response.status()}`);
}
checks.push(
  "Sidebar links return successful responses on the real app; no ingestion-log link or section remains.",
);
for (const view of ["analytics", "sync", "overview"]) {
  await page.goto(`http://localhost:8080/dashboard?view=${view}`, { waitUntil: "networkidle" });
  assert.ok(await page.getByRole("button", { name: "Continue with GitHub" }).count());
}
checks.push(
  "Live protected routes require GitHub login; signed-in component checks above used isolated fixtures, with no backend writes.",
);
await writeFile("ui-audit/interaction-report.json", JSON.stringify({ checks, errors }, null, 2));
await browser.close();
assert.deepEqual(errors, []);
console.log(checks.join("\n"));
