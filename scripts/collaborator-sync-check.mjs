// Isolated fixture browser checks; never fetches live collaborators or changes a real team.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const base = "http://127.0.0.1:8192/ui-audit/harness/team";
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
    await page.goto(`${base}?tab=manage`, { waitUntil: "networkidle" });
    await page.getByRole("heading", { name: "GitHub collaborators", exact: true }).waitFor();
    const auto = page.getByRole("checkbox", { name: "Auto-sync collaborators", exact: true });
    assert.equal(await auto.isChecked(), true);
    await auto.focus();
    await page.keyboard.press("Space");
    assert.equal(await auto.isChecked(), false);
    assert.equal(
      await page.getByRole("button", { name: "Sync now", exact: true }).isDisabled(),
      true,
    );
    await auto.click();
    await page.getByRole("button", { name: "Sync now", exact: true }).click();
    await page.getByText(/Roster refreshed: 1 added, 1 linked/).waitFor();
    for (const heading of ["Invite a team member", "GitHub repository"])
      assert.equal(await page.getByRole("heading", { name: heading, exact: true }).count(), 1);
    assert.equal(await page.getByRole("button", { name: "Send invite", exact: true }).count(), 1);
    await page.getByRole("tab", { name: "People", exact: true }).click();
    assert.equal(await page.getByText("Waiting for sign-in", { exact: true }).count(), 1);
    assert.equal(
      await page.getByRole("link", { name: "thin-thu", exact: true }).getAttribute("href"),
      "https://github.com/thin-thu",
    );
    await page.getByRole("tab", { name: "Activity", exact: true }).click();
    await page.getByRole("heading", { name: "Member overview", exact: true }).waitFor();
    await page.getByRole("tab", { name: "Manage", exact: true }).click();
    assert.equal(await page.getByLabel("Repository name or GitHub URL").count(), 1);
    await page
      .getByRole("heading", { name: "GitHub collaborators", exact: true })
      .evaluate((element) => {
        const container = element.closest(".app-content-scroll");
        const card = element.closest("section");
        container.scrollTop +=
          card.getBoundingClientRect().top - container.getBoundingClientRect().top - 16;
      });
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
      false,
    );
    await page.screenshot({ path: `ui-audit/collaborator-sync-${width}x${height}.png` });
    assert.deepEqual(errors, []);
    report.push({
      width,
      height,
      toggleKeyboard: true,
      syncNow: true,
      pendingIdentity: true,
      existingFeatures: true,
      errors,
    });
    await page.close();
  }
  const page = await browser.newPage({ viewport: { width: 1366, height: 900 } });
  await page.goto(`${base}?tab=manage&fixture=legacy-team`, { waitUntil: "networkidle" });
  assert.equal(
    await page.getByRole("checkbox", { name: "Auto-sync collaborators" }).isChecked(),
    true,
  );
  report.push({ existingLinkedTeamAutoEnables: true });
  await page.goto(`${base}?tab=manage&fixture=collaborator-error`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Sync now", exact: true }).click();
  await page.getByRole("alert").waitFor();
  assert.match(await page.getByRole("alert").innerText(), /roster is unchanged/);
  await page.getByRole("tab", { name: "People", exact: true }).click();
  assert.equal(await page.getByText("Waiting for sign-in", { exact: true }).count(), 1);
  report.push({ failedSyncKeepsRoster: true });
  await page.goto(`${base}?fixture=member`, { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: "Roster", exact: true }).waitFor();
  assert.equal(await page.getByRole("checkbox", { name: "Auto-sync collaborators" }).count(), 0);
  assert.equal(
    await page.getByRole("heading", { name: "Member overview", exact: true }).count(),
    0,
  );
  report.push({ regularMemberCannotManageSyncOrReadOverview: true });
  await writeFile(
    "ui-audit/collaborator-sync-browser-report.json",
    JSON.stringify(report, null, 2),
  );
  console.log(JSON.stringify(report, null, 2));
} finally {
  await browser.close();
}
