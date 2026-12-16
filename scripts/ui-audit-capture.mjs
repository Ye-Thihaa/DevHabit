import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
const phase = process.argv[2] ?? "before";
await mkdir("ui-audit", { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true });
const report = [];
for (const [width, height] of [
  [1920, 1080],
  [1366, 768],
]) {
  const page = await browser.newPage({ viewport: { width, height }, reducedMotion: "reduce" });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  if (phase === "before") {
    await page.goto("http://localhost:8080/dashboard?view=analytics", {
      waitUntil: "domcontentloaded",
    });
    await page.waitForTimeout(2000);
    await page.screenshot({ path: `ui-audit/before-live-${width}x${height}.png` });
  }
  for (const view of phase === "before" ? ["analytics"] : ["analytics", "sync", "overview"]) {
    await page.goto(`http://127.0.0.1:8192/ui-audit/harness/dashboard?view=${view}`, {
      waitUntil: "networkidle",
    });
    await page.waitForTimeout(700);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: `ui-audit/${phase}-${view}-${width}x${height}.png` });
    report.push({
      view,
      width,
      height,
      errors: [...errors],
      overflow: await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
      headings: await page.locator("h1,h2,h3").allTextContents(),
    });
    errors.length = 0;
  }
  await page.close();
}
await writeFile(`ui-audit/${phase}-browser-report.json`, JSON.stringify(report, null, 2));
await browser.close();
console.log(JSON.stringify(report, null, 2));
