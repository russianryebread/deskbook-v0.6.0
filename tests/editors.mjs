import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 850 } });
page.setDefaultTimeout(7000);
const fixture = createServer((req, res) =>
  res.end(
    req.url === "/site"
      ? "<p>Local fixture content</p>"
      : JSON.stringify({ content: [{ text: "Reply" }] }),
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
const stamp = String(Date.now()).slice(-7);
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
  await btn("Members");
  for (const kind of ["role", "group"]) {
    await btn(kind === "role" ? "Roles" : "Groups");
    await btn("New " + kind);
    await field("Name", kind + stamp);
    if (kind === "role") await page.getByLabel("chat", { exact: true }).check();
    await click("Create " + kind);
    await done();
    await page
      .getByText(kind + stamp, { exact: true })
      .first()
      .waitFor();
  }
  await btn("People");
  await btn("Add member");
  await field("Email", "ui" + stamp + "@example.com");
  await field("Full name", "UI Test " + stamp);
  await dialog.locator("[name=role]").selectOption("role" + stamp);
  await dialog.getByLabel("group" + stamp).check();
  await dialog.locator("[name=password]").fill("development-only-" + stamp);
  await click("Add member");
  await done();
  await page.getByText("UI Test " + stamp).waitFor();
  await btn("Governance");
  await btn("New rule");
  await field("Rule name", "Path " + stamp);
  await dialog.locator("[name=role]").selectOption("admin");
  await click("Add branch");
  await dialog.getByLabel("Equals").first().selectOption("admin");
  await click("+ Logical group");
  await dialog.getByLabel("Match").last().selectOption("NOT");
  await dialog.getByLabel("Equals").last().selectOption("customer");
  await field("Test query", "PTO");
  await click("Run simulation");
  await dialog.getByText("1 permitted source").waitFor();
  await snap("simulate");
  await click("New rule");
  await done();
  const row = page
    .getByText("Path " + stamp, { exact: true })
    .first()
    .locator("..");
  await btn("Edit", row);
  await field("Rule name", "Updated " + stamp);
  await click("Publish changes");
  await done();
  await page
    .getByText("Updated " + stamp, { exact: true })
    .first()
    .waitFor();
  await btn("Apps");
  await btn("Create app");
  await field("Installation name", "Site " + stamp);
  await click("Continue");
  await field("Website URL", "http://127.0.0.1:8138/site");
  await snap("setup");
  await click("Continue");
  await click("Continue");
  await click("Continue");
  await click("Test connection");
  await dialog.getByText(/Read 1 page/).waitFor();
  await click("Activate app");
  await done();
  await btn("Sync now");
  await page.getByText("1 page indexed", { exact: true }).first().waitFor();
  await btn("Chat");
  assert.equal(await page.getByText("Model settings").count(), 0);
  await btn("Settings");
  await btn("Add model");
  await click("Anthropic compatible");
  await field("Installation name", "Model " + stamp);
  await click("Continue");
  await field("Inference URL", "http://127.0.0.1:8138/anthropic");
  await field("Model ID", "demo");
  await click("Continue");
  await click("Continue");
  await click("Activate model");
  await done();
  await page.getByText("Model " + stamp, { exact: true }).waitFor();
  assert.deepEqual(errors, []);
  console.log("Editor checks passed");
} catch (e) {
  console.log(errors);
  await snap("edit-error");
  throw e;
} finally {
  fixture.close();
  await browser.close();
}
