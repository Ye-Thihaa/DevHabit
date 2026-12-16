// Browser tests use the isolated UI audit adapter. Writes never reach real accounts.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const base = "http://127.0.0.1:8192/ui-audit/harness";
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
    await page.goto(`${base}/team`, { waitUntil: "networkidle" });
    await page.getByRole("tab", { name: "People", exact: true }).waitFor();
    assert.equal(
      await page.getByRole("tab", { name: "People", exact: true }).getAttribute("aria-selected"),
      "true",
    );
    await page.getByRole("heading", { name: "Roster", exact: true }).waitFor();
    await page.getByRole("heading", { name: "Team updates", exact: true }).waitFor();
    assert.equal(
      await page.getByRole("heading", { name: "Create a team", exact: true }).count(),
      0,
    );
    assert.equal(
      await page.getByRole("heading", { name: "GitHub repository", exact: true }).count(),
      0,
    );
    await page.screenshot({ path: `ui-audit/team-people-${width}x${height}.png` });
    await page.getByRole("tab", { name: "People", exact: true }).focus();
    await page.keyboard.press("ArrowRight");
    await page.getByRole("heading", { name: "Member overview", exact: true }).waitFor();
    assert.match(page.url(), /tab=activity/);
    await page.getByRole("tab", { name: "Manage", exact: true }).click();
    await page.getByRole("heading", { name: "GitHub collaborators", exact: true }).waitFor();
    for (const heading of ["GitHub repository", "Invite a team member"])
      await page.getByRole("heading", { name: heading, exact: true }).waitFor();
    await page.getByText("Create another team", { exact: true }).click();
    await page.getByRole("heading", { name: "Create a team", exact: true }).waitFor();
    await page.getByText("Delete this team", { exact: true }).click();
    await page.getByRole("button", { name: "Delete team", exact: true }).click();
    await page.getByRole("button", { name: "Yes, delete it", exact: true }).waitFor();
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    await page.locator(".app-content-scroll").evaluate((el) => {
      el.scrollTop = 0;
    });
    await page.screenshot({ path: `ui-audit/team-manage-${width}x${height}.png` });
    await page.goBack({ waitUntil: "networkidle" });
    assert.equal(
      await page.getByRole("tab", { name: "Activity", exact: true }).getAttribute("aria-selected"),
      "true",
    );
    await page.goto(`${base}/settings?fixture=health-saved`, { waitUntil: "networkidle" });
    const waka = page.getByLabel("WakaTime connection health", { exact: true });
    await waka.getByText("Token saved", { exact: true }).waitFor();
    assert.equal(await page.getByText("OAuth connected —", { exact: true }).count(), 0);
    await page.screenshot({ path: `ui-audit/connection-settings-${width}x${height}.png` });
    await page.getByRole("button", { name: "Replace token", exact: true }).click();
    await page.getByLabel("New WakaTime OAuth access token").fill("fixture-replacement-oauth");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await waka.getByText("Token saved", { exact: true }).waitFor();
    await page.goto(`${base}/dashboard?view=sync`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Edit username", exact: true }).click();
    await page.getByLabel("GitHub username", { exact: true }).fill("updated-builder");
    await page.getByRole("button", { name: "Save username", exact: true }).click();
    await page
      .getByLabel("GitHub connection health", { exact: true })
      .getByText("Username saved", { exact: true })
      .waitFor();
    await page.getByRole("button", { name: "Sync last 30 days", exact: true }).click();
    await page
      .getByLabel("WakaTime connection health", { exact: true })
      .getByText("Last sync successful", { exact: true })
      .waitFor();
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
      false,
    );
    assert.deepEqual(errors, []);
    report.push({
      width,
      height,
      peopleDefault: true,
      keyboardTabs: true,
      history: true,
      manageFeatures: true,
      savedIsNotVerified: true,
      syncUpdatesHealth: true,
      errors,
    });
    await page.close();
  }
  const page = await browser.newPage({
    viewport: { width: 1366, height: 900 },
    reducedMotion: "reduce",
  });
  for (const [fixture, label] of [
    ["health-empty", "No activity received"],
    ["health-error", "Action needed"],
    ["health-success", "Last sync successful"],
    ["health-partial", "Partial data received"],
    ["health-disconnected", "Not set up"],
  ]) {
    await page.goto(`${base}/settings?fixture=${fixture}`, { waitUntil: "networkidle" });
    await page
      .getByLabel("WakaTime connection health", { exact: true })
      .getByText(label, { exact: true })
      .waitFor();
    await page.screenshot({ path: `ui-audit/connection-${fixture}.png` });
    report.push({ fixture, label, passed: true });
  }
  await page.goto(`${base}/dashboard?view=sync&fixture=health-empty`, { waitUntil: "networkidle" });
  const waka = page.getByLabel("WakaTime connection health", { exact: true });
  await waka.getByText("Check tracking setup", { exact: true }).click();
  assert.match(await waka.innerText(), /separate API key|API key in that plugin/);
  assert.match(await waka.innerText(), /cannot check your local plugin/);
  for (const tab of ["activity", "manage"]) {
    await page.goto(`${base}/team?tab=${tab}&fixture=member`, { waitUntil: "networkidle" });
    await page
      .getByRole("tab", { name: tab === "activity" ? "Activity" : "Manage", exact: true })
      .waitFor();
    assert.equal(
      await page.getByRole("heading", { name: "Member overview", exact: true }).count(),
      0,
    );
    assert.equal(await page.getByRole("button", { name: "Send invite", exact: true }).count(), 0);
    assert.equal(await page.getByRole("checkbox", { name: "Auto-sync collaborators" }).count(), 0);
  }
  await page.goto(`${base}/team?fixture=personal`, { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: "Create a team", exact: true }).waitFor();
  report.push({ trackingHelp: true, memberPermissions: true, noTeamSetupPreserved: true });
  await writeFile("ui-audit/health-team-browser-report.json", JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
} finally {
  await browser.close();
}
