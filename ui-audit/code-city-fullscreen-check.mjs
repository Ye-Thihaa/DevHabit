import { chromium } from "playwright";
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";

const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--enable-unsafe-swiftshader"],
});
const results = [];
const url = "http://127.0.0.1:8080/analytics/code-city?low=true";
for (const [width, height] of [
  [1920, 1080],
  [1366, 768],
  [375, 812],
]) {
  const page = await browser.newPage({ viewport: { width, height }, reducedMotion: "reduce" });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(url, { waitUntil: "networkidle" });
  await page.locator("canvas").waitFor({ state: "visible" });
  await page.waitForTimeout(1500);
  await page.locator("canvas").evaluate((element) => {
    window.__originalCityCanvas = element;
  });
  await page
    .getByRole("button", { name: "Enter Code City fullscreen", exact: true })
    .first()
    .click();
  const workspace = page.getByRole("region", { name: "Code City workspace", exact: true });
  await page.waitForFunction(() =>
    document.querySelector(".city-workspace")?.classList.contains("is-fullscreen"),
  );
  await page.waitForFunction(() => document.fullscreenElement === document.documentElement);
  const box = await workspace.boundingBox();
  assert.equal(Math.round(box.width), width);
  assert.equal(Math.round(box.height), height);
  assert.equal(
    await page.locator("canvas").evaluate((element) => element === window.__originalCityCanvas),
    true,
  );
  assert.equal(await page.locator("aside").first().getAttribute("inert"), "");
  const native = await page.evaluate(() => document.fullscreenElement === document.documentElement);
  assert.equal(native, true);
  const viewport = page.locator(".city-viewport");
  const sceneBox = await viewport.boundingBox();
  assert.ok(sceneBox.height >= 180);
  assert.equal(
    await workspace.evaluate((element) => element.scrollWidth > element.clientWidth),
    false,
  );
  await page.screenshot({ path: `ui-audit/code-city-fullscreen-${width}x${height}.png` });

  await page.getByRole("button", { name: "Replay activity", exact: true }).click();
  assert.equal(await page.getByRole("button", { name: "Pause replay", exact: true }).count(), 1);
  await page.getByRole("button", { name: "Zoom in", exact: true }).click();
  const picker = page.getByRole("combobox", { name: "Inspect a project module", exact: true });
  const moduleId = await picker.locator("option").nth(1).getAttribute("value");
  await picker.selectOption(moduleId);
  await page.locator(".city-inspector").waitFor({ state: "visible" });
  await page.getByRole("button", { name: "Close module details", exact: true }).click();

  const options = page.getByRole("button", { name: "Controls & team", exact: true });
  await options.click();
  assert.equal(await options.getAttribute("aria-expanded"), "true");
  await page
    .locator("#city-options")
    .getByRole("button", { name: /^galaxy$/i })
    .click();
  await page
    .locator("#city-options")
    .getByRole("button", { name: /^city$/i })
    .click();
  await page.locator("#city-options summary").filter({ hasText: "Scene settings" }).click();
  await page.getByRole("combobox", { name: "Building color metric", exact: true }).click();
  await page.getByRole("option", { name: "Bug density", exact: true }).click();
  await options.click();
  assert.equal(await options.getAttribute("aria-expanded"), "false");
  await page.getByRole("button", { name: "Exit Code City fullscreen", exact: true }).click();
  await page.waitForFunction(
    () => !document.querySelector(".city-workspace")?.classList.contains("is-fullscreen"),
  );
  assert.equal(await page.evaluate(() => document.fullscreenElement), null);
  assert.equal(await page.locator("aside").first().getAttribute("inert"), null);
  assert.equal(await page.getByRole("button", { name: "Pause replay", exact: true }).count(), 1);
  assert.equal(
    await page.locator("canvas").evaluate((element) => element === window.__originalCityCanvas),
    true,
  );
  await page.getByRole("button", { name: "Pause replay", exact: true }).click();

  // Browser-driven exit uses fullscreenchange to restore the normal layout.
  await page
    .getByRole("button", { name: "Enter Code City fullscreen", exact: true })
    .first()
    .click();
  await page.evaluate(() => document.exitFullscreen());
  await page.waitForFunction(
    () => !document.querySelector(".city-workspace")?.classList.contains("is-fullscreen"),
  );
  results.push({
    width,
    height,
    nativeFullscreen: native,
    sceneHeight: sceneBox.height,
    canvasPreserved: true,
    replayPreserved: true,
    moduleInspector: true,
    portalledMetricMenu: true,
    browserExitRestored: true,
    errors,
  });
  assert.deepEqual(errors, []);
  await page.close();
}

// Unsupported browser / denied fullscreen falls back to an expanded page.
const fallback = await browser.newPage({
  viewport: { width: 1366, height: 768 },
  reducedMotion: "reduce",
});
await fallback.goto(url, { waitUntil: "networkidle" });
await fallback.locator("canvas").waitFor({ state: "visible" });
await fallback.evaluate(() => {
  document.documentElement.requestFullscreen = () =>
    Promise.reject(new Error("Fullscreen disabled for test"));
});
await fallback
  .getByRole("button", { name: "Enter Code City fullscreen", exact: true })
  .first()
  .click();
await fallback.waitForFunction(() =>
  document.querySelector(".city-workspace")?.classList.contains("is-fullscreen"),
);
assert.equal(await fallback.evaluate(() => document.fullscreenElement), null);
await fallback.keyboard.press("Escape");
await fallback.waitForFunction(
  () => !document.querySelector(".city-workspace")?.classList.contains("is-fullscreen"),
);
assert.equal(await fallback.evaluate(() => document.body.style.overflow), "");
results.push({ fallbackExpandedView: true, escapeRestored: true });
await browser.close();
await writeFile("ui-audit/code-city-fullscreen-report.json", JSON.stringify(results, null, 2));
console.log(JSON.stringify(results, null, 2));
