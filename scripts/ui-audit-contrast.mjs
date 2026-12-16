import { chromium } from "playwright";
import { writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
await page.goto("http://127.0.0.1:8192/ui-audit/harness/dashboard?view=analytics", {
  waitUntil: "networkidle",
});
const reports = [];
for (const theme of ["dark", "light"]) {
  if (theme === "light") await page.getByRole("button", { name: "Toggle color theme" }).click();
  await page.waitForTimeout(350);
  const report = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const context = canvas.getContext("2d");
    const rgba = (color) => {
      context.clearRect(0, 0, 1, 1);
      context.fillStyle = color;
      context.fillRect(0, 0, 1, 1);
      return Array.from(context.getImageData(0, 0, 1, 1).data);
    };
    const luminance = (rgb) =>
      rgb
        .map((value) => value / 255)
        .map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4))
        .reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
    const samples = Array.from(
      document.querySelectorAll(
        ".app-main p.text-muted-foreground, .app-main h2, .app-main .stat-num, header h1, nav a, nav p",
      ),
    )
      .filter((element) => element.textContent.trim() && element.getClientRects().length > 0)
      .map((element) => {
        const ancestors = [];
        for (let current = element; current; current = current.parentElement)
          ancestors.unshift(current);
        let background = [255, 255, 255];
        for (const ancestor of ancestors) {
          const color = rgba(getComputedStyle(ancestor).backgroundColor);
          background = background.map(
            (value, index) => (color[index] * color[3]) / 255 + value * (1 - color[3] / 255),
          );
        }
        const style = getComputedStyle(element);
        const color = rgba(style.color);
        const foreground = background.map(
          (value, index) => (color[index] * color[3]) / 255 + value * (1 - color[3] / 255),
        );
        const a = luminance(foreground),
          b = luminance(background);
        return {
          label: element.textContent.slice(0, 70) || element.getAttribute("aria-label"),
          fontSize: style.fontSize,
          contrast: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05),
        };
      });
    return { dark: document.documentElement.classList.contains("dark"), samples };
  });
  assert.equal(report.dark, theme === "dark");
  assert.ok(report.samples.every((sample) => sample.contrast >= 4.5));
  reports.push({ theme, ...report });
}
await writeFile("ui-audit/contrast-report.json", JSON.stringify(reports, null, 2));
await browser.close();
console.log(
  reports.map((report) => ({
    theme: report.theme,
    minimum: Math.min(...report.samples.map((sample) => sample.contrast)),
  })),
);
