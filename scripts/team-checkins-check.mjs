// Browser writes are confined to the UI-audit fixture's local storage, never real team data.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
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
    const errors = [];
    page.on("pageerror", (err) => errors.push(err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });
    await page.goto(base, { waitUntil: "networkidle" });
    const updates = page.locator("#team-updates");
    const brief = page
      .getByRole("heading", { name: "Weekly team brief", exact: true })
      .locator("xpath=ancestor::section[1]");
    assert.match(await brief.innerText(), /1 reported a blocker; 1 asked for help/);
    assert.match(await brief.innerText(), /1 outdated update is excluded/);
    await page.getByRole("link", { name: "View team updates", exact: true }).click();
    assert.equal(await page.evaluate(() => scrollY), 0);
    assert.equal(
      await page.locator("header").evaluate((element) => element.getBoundingClientRect().top),
      0,
    );
    assert.equal(await updates.getByText("Outdated", { exact: true }).count(), 1);
    const add = page.getByRole("button", { name: "Add my check-in", exact: true });
    await add.focus();
    await page.keyboard.press("Enter");
    const form = page.getByRole("form", { name: "Your team check-in" });
    await form.waitFor();
    assert.equal(await form.getByRole("button", { name: "Share check-in" }).isDisabled(), true);
    await page.getByLabel("Working on", { exact: true }).fill("Testing login <b>plain text</b>");
    await page.getByLabel("Blocked by", { exact: true }).fill("Need a test account");
    await page.getByLabel("Need help with", { exact: true }).fill("");
    assert.equal(
      await page.getByLabel("Working on", { exact: true }).getAttribute("maxlength"),
      "280",
    );
    await page.screenshot({ path: `ui-audit/team-checkins-form-${width}x${height}.png` });
    await form.getByRole("button", { name: "Share check-in" }).click();
    await updates.getByText("Check-in shared with your team.", { exact: true }).waitFor();
    assert.equal(await updates.locator("b").count(), 0);
    assert.match(await brief.innerText(), /2 reported blockers; 1 asked for help/);
    assert.equal(await updates.locator("li").count(), 3);
    await page.reload({ waitUntil: "networkidle" });
    await updates.getByText("Testing login <b>plain text</b>", { exact: true }).waitFor();
    await page.getByRole("button", { name: "Update my check-in" }).click();
    assert.equal(
      await page.getByLabel("Blocked by", { exact: true }).inputValue(),
      "Need a test account",
    );
    await page.getByLabel("Blocked by", { exact: true }).fill("");
    await page.getByLabel("Working on", { exact: true }).fill("Testing complete");
    await page.getByRole("button", { name: "Share check-in" }).click();
    await updates.getByText("Testing complete", { exact: true }).waitFor();
    assert.match(await brief.innerText(), /1 reported a blocker; 1 asked for help/);
    assert.equal(await updates.locator("li").count(), 3);
    await updates.evaluate((element) => {
      const container = element.closest(".app-content-scroll");
      container.scrollTop +=
        element.getBoundingClientRect().top - container.getBoundingClientRect().top - 16;
    });
    await page.screenshot({ path: `ui-audit/team-checkins-saved-${width}x${height}.png` });
    await page.getByRole("button", { name: "Update my check-in" }).click();
    await page.getByRole("button", { name: "Remove my check-in" }).click();
    await updates.getByText("Your check-in was removed.", { exact: true }).waitFor();
    assert.equal(await updates.locator("li").count(), 2);
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
      false,
    );
    assert.deepEqual(errors, []);
    report.push({
      width,
      height,
      saveEditRemove: true,
      refreshPersistence: true,
      keyboard: true,
      staleExcluded: true,
      plainText: true,
      errors,
    });
    await page.close();
  }
  const page = await browser.newPage({
    viewport: { width: 1366, height: 900 },
    reducedMotion: "reduce",
  });
  await page.goto(`${base}?fixture=member`, { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: "Your weekly brief", exact: true }).waitFor();
  assert.match(
    await page.locator("main").innerText(),
    /Team-wide activity totals remain manager-only/,
  );
  await page.getByRole("button", { name: "Add my check-in" }).click();
  await page.getByLabel("Working on", { exact: true }).fill("Member update");
  await page.getByRole("button", { name: "Share check-in" }).click();
  await page.getByText("Member update", { exact: true }).waitFor();
  await page.locator("#home-scope").selectOption("personal");
  assert.equal(await page.locator("#team-updates").count(), 0);
  report.push({
    regularMemberCanShare: true,
    privateMetricsStayPersonal: true,
    personalScopeIsolated: true,
  });

  await page.goto(`${base}?fixture=save-error`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Update my check-in" }).click();
  await page.getByLabel("Working on", { exact: true }).fill("Keep this draft");
  await page.getByRole("button", { name: "Share check-in" }).click();
  await page.getByRole("alert").waitFor();
  assert.equal(
    await page.getByLabel("Working on", { exact: true }).inputValue(),
    "Keep this draft",
  );
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  report.push({ failedSaveKeepsDraft: true, cancelWorks: true });
  for (const fixture of ["checkins-loading", "checkins-empty", "personal"]) {
    if (fixture === "checkins-empty")
      await page.evaluate(() => localStorage.removeItem("ui-audit:check-in:audit-team"));
    await page.goto(`${base}?fixture=${fixture}`, { waitUntil: "networkidle" });
    if (fixture === "checkins-loading") await page.getByLabel("Loading team check-ins").waitFor();
    if (fixture === "checkins-empty")
      assert.match(await page.locator("#team-updates").innerText(), /No shared check-ins yet/);
    if (fixture === "personal") assert.equal(await page.locator("#team-updates").count(), 0);
    report.push({ fixture, passed: true });
  }
  await writeFile("ui-audit/team-checkins-browser-report.json", JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
} finally {
  await browser.close();
}
