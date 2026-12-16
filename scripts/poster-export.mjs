import { copyFile, mkdir, readFile, writeFile, access } from "node:fs/promises";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { chromium } from "playwright";
import sharp from "sharp";
import QRCode from "qrcode";
import jsQR from "jsqr";
import { posterCopy as copy } from "../poster/copy.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const assets = path.join(root, "public/poster/assets");
const output = path.join(root, "exports");
const base = process.env.POSTER_BASE_URL ?? "http://127.0.0.1:8190";
const captureBase = "http://127.0.0.1:8191";
const processes = [];
let browser;
const report = {
  screenshotSource: "",
  avatars: [],
  variants: [],
  exports: [],
  todos: [...copy.todos],
};

async function exists(file) {
  try {
    await access(file);
    return true;
  } catch {
    return false;
  }
}
function launch(args, env = {}) {
  const child = spawn(process.execPath, args, {
    cwd: root,
    env: { ...process.env, ...env },
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  let logs = "";
  child.stdout.on("data", (chunk) => {
    logs = (logs + chunk).slice(-5000);
  });
  child.stderr.on("data", (chunk) => {
    logs = (logs + chunk).slice(-5000);
  });
  processes.push(child);
  return { child, logs: () => logs };
}
async function waitForServer(url, server) {
  const start = Date.now();
  while (Date.now() - start < 90_000) {
    if (server?.child.exitCode !== null && server?.child.exitCode !== undefined)
      throw new Error(server.logs());
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(2000) });
      if (response.ok) return;
    } catch {
      /* Starting. */
    }
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
  throw new Error(`Server did not start: ${url}\n${server?.logs() ?? ""}`);
}
async function settle(page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      [...document.images].map(async (image) => {
        if (!image.complete)
          await new Promise((resolve) => {
            image.addEventListener("load", resolve, { once: true });
            image.addEventListener("error", resolve, { once: true });
          });
        if (image.naturalWidth) await image.decode();
      }),
    );
  });
  await page.waitForTimeout(500);
}
async function prepareAssets() {
  await mkdir(assets, { recursive: true });
  await mkdir(output, { recursive: true });
  for (const weight of [400, 500, 700])
    await copyFile(
      path.join(
        root,
        `node_modules/@fontsource/space-grotesk/files/space-grotesk-latin-${weight}-normal.woff2`,
      ),
      path.join(assets, `space-grotesk-${weight}.woff2`),
    );
  await copyFile(
    path.join(root, "node_modules/@fontsource/space-grotesk/LICENSE"),
    path.join(assets, "FONT-LICENSE.txt"),
  );
  await copyFile(path.join(root, "public/favicon.svg"), path.join(assets, "logo.svg"));
  const qr = await QRCode.toString(copy.repoUrl, {
    type: "svg",
    errorCorrectionLevel: "M",
    margin: 4,
    width: 600,
    color: { dark: "#000000", light: "#ffffff" },
  });
  await writeFile(path.join(assets, "repo-qr.svg"), qr);
  await sharp(Buffer.from(qr)).resize(600, 600).png().toFile(path.join(output, "repo-qr.png"));
  for (const [index, person] of copy.team.entries()) {
    const destination = path.join(assets, `avatar-${person.login}.png`);
    if ((await exists(destination)) && process.env.POSTER_REFRESH_AVATARS !== "1") {
      report.avatars.push({ login: person.login, source: "cached-local" });
      continue;
    }
    try {
      const response = await fetch(person.avatarUrl, { signal: AbortSignal.timeout(12_000) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      await sharp(Buffer.from(await response.arrayBuffer()))
        .resize(256, 256)
        .png()
        .toFile(destination);
      report.avatars.push({ login: person.login, source: "github" });
    } catch {
      const initials = person.name
        .split(" ")
        .slice(0, 2)
        .map((word) => word[0])
        .join("");
      const fill = ["#43548c", "#5968a0", "#384774", "#6474ac", "#4d5c95"][index];
      await sharp(
        Buffer.from(
          `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" rx="128" fill="${fill}"/><text x="128" y="153" text-anchor="middle" font-family="sans-serif" font-size="80" fill="white">${initials}</text></svg>`,
        ),
      )
        .png()
        .toFile(destination);
      report.avatars.push({ login: person.login, source: "initials-fallback" });
    }
  }
}
async function captureDashboard() {
  if (process.env.POSTER_SCREENSHOT) {
    await sharp(path.resolve(process.env.POSTER_SCREENSHOT))
      .png()
      .toFile(path.join(assets, "dashboard.png"));
    report.screenshotSource = "User-supplied screenshot (POSTER_SCREENSHOT)";
    return;
  }
  const captureServer = launch([
    "node_modules/vite/bin/vite.js",
    "--config",
    "scripts/poster-capture.config.mjs",
  ]);
  await waitForServer(`${captureBase}/poster/capture/index.html`, captureServer);
  const context = await browser.newContext({
    viewport: { width: 1720, height: 1200 },
    deviceScaleFactor: 2,
    colorScheme: "dark",
    reducedMotion: "reduce",
  });
  await context.route("**/*", (route) =>
    new URL(route.request().url()).origin === captureBase ? route.continue() : route.abort(),
  );
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${captureBase}/poster/capture/index.html`, { waitUntil: "networkidle" });
  await settle(page);
  await page.waitForFunction(() => document.querySelectorAll(".recharts-line-curve").length >= 3);
  if (errors.length) throw new Error(`Dashboard capture failed: ${errors.join("; ")}`);
  report.captureTypography = await page.evaluate(() => {
    const root = document.getElementById("dashboard-capture");
    const fonts = [...root.querySelectorAll("*")]
      .filter(
        (element) =>
          element.getClientRects().length &&
          [...element.childNodes].some(
            (node) => node.nodeType === Node.TEXT_NODE && node.textContent.trim(),
          ),
      )
      .map((element) => parseFloat(getComputedStyle(element).fontSize));
    return { minimumSourceFont: Math.min(...fonts), sourcePixelRatio: window.devicePixelRatio };
  });
  await page
    .locator("#dashboard-capture")
    .screenshot({ path: path.join(assets, "dashboard.png"), animations: "disabled" });
  report.screenshotSource =
    "Actual TrendsCard React component with enlarged print-only styling and consistent 7-day totals, isolated read-only deterministic fixtures; not a signed-in live dashboard";
  await context.close();
}
async function auditPoster(page) {
  return page.evaluate(() => {
    const poster = document.getElementById("vinyl-poster");
    if (!poster) throw new Error("Missing poster");
    const bounds = poster.getBoundingClientRect();
    const issues = [];
    const elements = [...poster.querySelectorAll("[data-print-text], [data-safe]")];
    const textRects = [];
    for (const element of elements) {
      const rect = element.getBoundingClientRect();
      const label = (element.textContent || element.getAttribute("alt") || element.tagName)
        .trim()
        .slice(0, 100);
      if (
        rect.left - bounds.left < 224 ||
        rect.top - bounds.top < 224 ||
        rect.right - bounds.left > 3376 ||
        rect.bottom - bounds.top > 4276
      )
        issues.push(`Safe-margin violation: ${label}`);
      if (element.hasAttribute("data-print-text")) {
        if (parseFloat(getComputedStyle(element).fontSize) < 76)
          issues.push(`Text below 76px: ${label}`);
        if (
          element.scrollWidth > element.clientWidth + 2 ||
          element.scrollHeight > element.clientHeight + 2
        )
          issues.push(
            `Clipped text: ${label} (scroll ${element.scrollWidth}x${element.scrollHeight}, box ${element.clientWidth}x${element.clientHeight})`,
          );
        textRects.push({
          label,
          left: rect.left,
          top: rect.top,
          right: rect.right,
          bottom: rect.bottom,
        });
      }
    }
    for (let i = 0; i < textRects.length; i++)
      for (let j = i + 1; j < textRects.length; j++) {
        const a = textRects[i],
          b = textRects[j];
        if (
          Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 &&
          Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2
        )
          issues.push(`Text overlap: ${a.label} / ${b.label}`);
      }
    const qr = poster.querySelector("[data-qr]").getBoundingClientRect();
    if (qr.width < 600 || qr.height < 600) issues.push("QR below 4 x 4 inches");
    if (bounds.width !== 3600 || bounds.height !== 4500)
      issues.push("Incorrect fixed poster dimensions");
    if (parseFloat(getComputedStyle(poster.querySelector("h1")).fontSize) < 280)
      issues.push("Headline below 280px");
    const broken = [...poster.querySelectorAll("img")]
      .filter((image) => !image.complete || image.naturalWidth === 0)
      .map((image) => image.src);
    if (broken.length) issues.push(`Missing image assets: ${broken.join(", ")}`);
    const dashboard = poster.querySelector(".vinyl-dashboard-image");
    const imageBounds = dashboard.getBoundingClientRect();
    const dashboardScale = Math.min(
      imageBounds.width / dashboard.naturalWidth,
      imageBounds.height / dashboard.naturalHeight,
    );
    return {
      issues,
      width: bounds.width,
      height: bounds.height,
      qr: {
        left: qr.left - bounds.left,
        top: qr.top - bounds.top,
        width: qr.width,
        height: qr.height,
      },
      checkedElements: elements.length,
      dashboardScale,
      fonts: [...document.fonts].map((font) => ({ family: font.family, status: font.status })),
    };
  });
}
try {
  await prepareAssets();
  const installedChrome = path.join(
    process.env.ProgramFiles ?? "C:/Program Files",
    "Google/Chrome/Application/chrome.exe",
  );
  const executable =
    process.env.POSTER_CHROMIUM_EXECUTABLE ??
    (!(await exists(chromium.executablePath())) && (await exists(installedChrome))
      ? installedChrome
      : undefined);
  browser = await chromium.launch({
    headless: true,
    ...(executable ? { executablePath: executable } : {}),
  });
  await captureDashboard();
  let server;
  if (!process.env.POSTER_BASE_URL)
    server = launch([
      "node_modules/vite/bin/vite.js",
      "--config",
      "scripts/poster-preview.config.mjs",
    ]);
  await waitForServer(`${base}/poster`, server);
  const context = await browser.newContext({
    viewport: { width: 3600, height: 4500 },
    deviceScaleFactor: 1,
    reducedMotion: "reduce",
    colorScheme: "dark",
  });
  const blocked = new Set();
  await context.route("**/*", (route) => {
    if (new URL(route.request().url()).origin !== new URL(base).origin) {
      blocked.add(new URL(route.request().url()).origin);
      return route.abort();
    }
    return route.continue();
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  for (const [variant, name] of [
    ["background", "with-background"],
    ["plain", "without-background"],
  ]) {
    await page.goto(`${base}/poster?variant=${variant}`, { waitUntil: "networkidle" });
    // Root document font links are deliberately blocked; the poster's fonts are local.
    await settle(page);
    const audit = await auditPoster(page);
    if (report.captureTypography) {
      audit.minimumDashboardTextPx =
        report.captureTypography.minimumSourceFont *
        report.captureTypography.sourcePixelRatio *
        audit.dashboardScale;
      if (audit.minimumDashboardTextPx < 60)
        audit.issues.push(
          `Dashboard text below 60px after scaling: ${audit.minimumDashboardTextPx}`,
        );
    }
    report.variants.push({ variant, name, audit });
    report.blockedExternalOrigins = [...blocked];
    if (errors.length) throw new Error(`Poster runtime errors: ${errors.join("; ")}`);
    if (audit.issues.length)
      throw new Error(`Poster layout validation failed:\n${audit.issues.join("\n")}`);
    const png = await page
      .locator("#vinyl-poster")
      .screenshot({ animations: "disabled", type: "png" });
    for (const [width, height, density] of [
      [3600, 4500, 150],
      [2400, 3000, 100],
      [1200, 1500, 50],
    ]) {
      const destination = path.join(output, `poster-${name}-${width}x${height}.png`);
      await sharp(png)
        .resize(width, height, { kernel: "lanczos3" })
        .withMetadata({ density })
        .png()
        .toFile(destination);
      const metadata = await sharp(destination).metadata();
      if (metadata.width !== width || metadata.height !== height || metadata.density !== density)
        throw new Error(`Incorrect exported PNG dimensions or density: ${destination}`);
      report.exports.push({
        variant,
        file: path.basename(destination),
        width,
        height,
        dpi: metadata.density,
      });
      if (variant === "background")
        await copyFile(destination, path.join(output, `poster-${width}x${height}.png`));
    }
    const qrPixels = await sharp(path.join(output, `poster-${name}-3600x4500.png`))
      .extract({
        left: Math.round(audit.qr.left),
        top: Math.round(audit.qr.top),
        width: 600,
        height: 600,
      })
      .ensureAlpha()
      .raw()
      .toBuffer();
    const decoded = jsQR(new Uint8ClampedArray(qrPixels), 600, 600);
    if (decoded?.data !== copy.repoUrl)
      throw new Error("Exported poster QR failed scan validation");
    report.variants.at(-1).qrDecodedUrl = decoded.data;
  }
  const left = await sharp(path.join(output, "poster-with-background-1200x1500.png")).toBuffer();
  const right = await sharp(
    path.join(output, "poster-without-background-1200x1500.png"),
  ).toBuffer();
  await sharp({ create: { width: 2400, height: 1500, channels: 3, background: "#ffffff" } })
    .composite([
      { input: left, left: 0, top: 0 },
      { input: right, left: 1200, top: 0 },
    ])
    .png()
    .toFile(path.join(output, "poster-comparison.png"));
  await context.close();
  await writeFile(path.join(output, "poster-validation.json"), JSON.stringify(report, null, 2));
  await writeFile(
    path.join(output, "PRINT-NOTES.txt"),
    `DevHabit vinyl banner\nPrint size: 24 x 30 inches (portrait).\nTwo versions: with-background (pale blue artwork), without-background (plain white, not transparent).\nMasters: poster-with-background-3600x4500.png and poster-without-background-3600x4500.png at 150 DPI.\nEach version also has 2400x3000 backup and 1200x1500 preview PNGs.\nposter-comparison.png is for review only; do not print it as a single banner.\nImportant content stays at least 1.5 inches inside every edge.\nMain poster text is at least 76px; headline is 340px.\nQR is 4 x 4 inches with a four-module white quiet zone.\nRGB PNG: let the print shop convert using its printer's profile.\nAdd hems/eyelet material outside the 24 x 30 artwork; do not crop the safe area.\n\nTODO before final printing:\n${copy.todos.map((todo) => `- ${todo}`).join("\n")}\n\nScreenshot provenance: ${report.screenshotSource}\n`,
  );
  console.log(JSON.stringify(report, null, 2));
} finally {
  await browser?.close();
  for (const child of processes.reverse()) {
    if (child.exitCode === null) {
      if (process.platform === "win32")
        await new Promise((resolve) => {
          const killer = spawn("taskkill", ["/PID", String(child.pid), "/T", "/F"], {
            windowsHide: true,
            stdio: "ignore",
          });
          killer.on("close", resolve);
        });
      else child.kill("SIGTERM");
    }
  }
}
