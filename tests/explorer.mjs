import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1410, height: 980 } });
page.setDefaultTimeout(8000);
let text = "Original";
const stamp = String(Date.now()).slice(-6);
const name = "Source " + stamp,
  target = "Archive " + stamp,
  second = "Projects " + stamp;
const fixture = createServer((req, res) =>
  res.end(
    `<title>Report ${stamp}</title><p class="promo">Do not include</p><p>${text} value</p>`,
  ),
);
fixture.listen(8138, "127.0.0.1");
const btn = (name, scope = page) =>
  scope.getByRole("button", { name, exact: true }).first().click();
const dialog = page.getByRole("dialog");
const click = (name) => btn(name, dialog);
const field = (s, v) => page.getByLabel(s, { exact: true }).first().fill(v);
const snap = async (name) => {
  await page.waitForTimeout(300);
  await page.screenshot({ path: "/tmp/desk-" + name + ".png" });
};
const done = () => dialog.waitFor({ state: "hidden" });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const row = (x) => page.locator('[data-entry="' + x + '"]');
const tree = (x) => page.locator('.directory [data-drop="' + x + '"]');
const first = "Report " + stamp;
const create = async (name) => {
  await btn("New group");
  await field("Name", name);
  await click("Create group");
  await done();
};
try {
  await page.goto("http://127.0.0.1:8137");
  await field("Email", "admin@example.com");
  await field(
    "Password",
    readFileSync("LOGIN.md", "utf8")
      .match(/- password: (.+)/)[1]
      .trim(),
  );
  await btn("Sign in");
  await btn("Apps");
  await btn("Add website");
  await field("Installation name", name);
  assert.equal(
    await dialog.locator("[name=slug]").inputValue(),
    "source-" + stamp,
  );
  await click("Continue");
  await field("Website URL", "http://127.0.0.1:8138/");
  await click("Continue");
  await click("Add filter");
  await dialog.getByLabel("Filter type").selectOption("class");
  await field("Class name", "promo");
  await dialog.getByText("Preview filters").click();
  await field("Sample HTML", '<p class="promo">Ads</p><p>Include</p>');
  await click("Run preview");
  await dialog.getByText(/Sample page\s+Include/).waitFor();
  await snap("filters");
  await click("Continue");
  await click("Continue");
  await click("Activate app");
  await done();
  const card = page
    .getByRole("heading", { name, exact: true })
    .locator("../../..");
  const sync = async () => {
    await btn("Sync now", card);
    await page.getByText("1 page indexed", { exact: true }).first().waitFor();
  };
  await sync();
  await btn("Knowledge");
  await create(target);
  await create(second);
  await snap("explorer");
  await btn(name, page.locator(".directory"));
  await row(first).waitFor();
  await row(first).dragTo(tree("website"));
  assert.equal(await dialog.count(), 0);
  await row(first).dragTo(tree("archive-" + stamp));
  await dialog.getByText(/This copy is independent/).waitFor();
  await snap("confirm");
  await click("Copy snapshot");
  await done();
  assert.equal(await row(first).count(), 1);
  await btn(target, page.locator(".directory"));
  await row(first).waitFor();
  await row(first).dragTo(tree("source-" + stamp));
  assert.equal(await dialog.count(), 0);
  assert.equal(await row(first).count(), 1);
  await row(first).dragTo(tree("projects-" + stamp));
  await row(first).waitFor({ state: "hidden" });
  await btn(second, page.locator(".directory"));
  await row(first).getByRole("button").click();
  await dialog.getByText("Original value", { exact: true }).waitFor();
  await page.keyboard.press("Escape");
  await done();
  text = "Changed";
  await btn("Apps");
  await sync();
  await card.getByRole("link").click();
  await row(first).getByRole("button").click();
  assert.equal(
    await dialog.locator("[name=body]").inputValue(),
    "Changed value",
  );
  await page.keyboard.press("Escape");
  await done();
  await btn(second, page.locator(".directory"));
  await row(first).getByRole("button").click();
  await dialog.getByText("Original value", { exact: true }).waitFor();
  await page.keyboard.press("Escape");
  await done();
  await create("Subgroup " + stamp);
  await row(first).getByRole("checkbox").check();
  await row("Subgroup " + stamp)
    .getByRole("checkbox")
    .check();
  await page.getByText("2 selected").waitFor();
  await btn("Clear selection");
  await row("Subgroup " + stamp)
    .getByRole("button")
    .click();
  await page.locator(".crumbs").getByText(second).waitFor();
  await btn("Group details");
  await field("Category", "Reports");
  await field("Tags (comma separated)", "company, paid");
  await click("Save details");
  await done();
  await page.getByText("#company").first().waitFor();
  await snap("nested");
  assert.deepEqual(errors, []);
  console.log("Explorer and drag checks passed");
} catch (e) {
  console.log(errors);
  await snap("explorer-error");
  throw e;
} finally {
  fixture.close();
  await browser.close();
}
