// Isolated adapter only: browser writes stay in localStorage, never in Convex.
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { chromium } from "playwright";

const base = "http://127.0.0.1:8192/ui-audit/harness";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const report = [];
const retired = /coffee|ai.?tool.?usage|task.?difficulty|experience.?level|programming.?score/i;
try {
  for (const [width, height] of [
    [1920, 1080],
    [1366, 768],
    [375, 812],
  ]) {
    for (const manual of [false, true]) {
      const page = await browser.newPage({ viewport: { width, height }, reducedMotion: "reduce" });
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("console", (message) => {
        if (message.type() === "error") errors.push(message.text());
      });
      const url = `${base}/log${manual ? "?fixture=log-manual" : ""}`;
      await page.goto(url, { waitUntil: "networkidle" });
      await page.getByLabel("Sleep Hours", { exact: true }).waitFor();
      assert.doesNotMatch(await page.locator("main").innerText(), retired);
      assert.equal(await page.getByRole("combobox").count(), 0);
      assert.equal(await page.getByRole("spinbutton").count(), manual ? 3 : 1);
      await page.getByLabel("Sleep Hours", { exact: true }).fill("7.5");
      if (manual) {
        await page.getByLabel("Coding Hours", { exact: true }).fill("4");
        await page.getByLabel("Problems Solved", { exact: true }).fill("2");
      }
      await page.getByRole("button", { name: "Save Log", exact: true }).click();
      await page.getByRole("status").filter({ hasText: "Log saved for" }).waitFor();
      const saved = await page.evaluate(() => {
        const key = Object.keys(localStorage).find((name) =>
          name.startsWith("ui-audit:daily-log:"),
        );
        return JSON.parse(localStorage.getItem(key));
      });
      assert.doesNotMatch(JSON.stringify(saved), retired);
      assert.equal(saved.sleepHours, 7.5);
      assert.equal(saved.codingHours, manual ? 4 : undefined);
      assert.equal(saved.problemsSolved, manual ? 2 : undefined);
      await page.reload({ waitUntil: "networkidle" });
      await page.getByRole("button", { name: "Update Log", exact: true }).waitFor();
      assert.equal(await page.getByLabel("Sleep Hours", { exact: true }).inputValue(), "7.5");
      await page.getByLabel("Sleep Hours", { exact: true }).fill("8");
      await page.getByRole("button", { name: "Update Log", exact: true }).click();
      await page.getByRole("status").filter({ hasText: "updated" }).waitFor();
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        true,
      );
      await page.screenshot({
        path: `ui-audit/daily-log-${manual ? "manual" : "connected"}-${width}x${height}.png`,
      });
      await page.goto(`${base}/dashboard?view=analytics`, { waitUntil: "networkidle" });
      await page.getByRole("heading", { name: "Metrics & data coverage" }).waitFor();
      assert.doesNotMatch(await page.locator("main").innerText(), retired);
      assert.equal(await page.getByRole("meter").count(), 13);
      const download = page.waitForEvent("download");
      await page.getByRole("button", { name: "Export CSV", exact: true }).click();
      const csv = await readFile(await (await download).path(), "utf8");
      assert.doesNotMatch(csv, retired);
      assert.match(csv.split("\n")[0], /sleepHours/);
      assert.match(csv.split("\n")[0], /commits/);
      assert.deepEqual(errors, []);
      report.push({
        width,
        height,
        manual,
        save: true,
        edit: true,
        reload: true,
        analytics: true,
        csv: true,
        errors,
      });
      await page.close();
    }
  }
  await writeFile("ui-audit/retired-habits-browser-report.json", JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
} finally {
  await browser.close();
}
