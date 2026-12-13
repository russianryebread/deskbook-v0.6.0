import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1360, height: 900 } });
page.setDefaultTimeout(5000);
page.on("pageerror", (e) => console.error(e.message));
const click = (name) =>
  page.getByRole("button", { name, exact: true }).first().click();
const field = (s, v) => page.getByLabel(s, { exact: true }).fill(v);
const snap = (name) => page.screenshot({ path: "/tmp/desk-" + name + ".png" });
const origin = "http://127.0.0.1:8000";
try {
  await page.goto(origin);
  await page.waitForTimeout(450);
  await snap("login");
  await field("Email", "admin@example.com");
  await field(
    "Password",
    readFileSync("LOGIN.md", "utf8")
      .match(/- password: (.+)/)[1]
      .trim(),
  );
  await click("Sign in");
  await page.getByText("Recent traces").waitFor({ timeout: 12000 });
  await snap("home");
  await click("Governance");
  if (await page.getByText("Browser test deny", { exact: true }).count()) {
    await page
      .getByText("Browser test deny", { exact: true })
      .first()
      .locator("..")
      .getByRole("button", { name: "Remove rule" })
      .click();
    await click("Remove");
    await page
      .getByText("Browser test deny", { exact: true })
      .waitFor({ state: "hidden" });
  }
  await click("New rule");
  await field("Rule name", "Browser test deny");
  await page.locator("[name=role]").selectOption("admin");
  await page.locator("[name=effect]").selectOption("deny");
  await field("Query contains (optional)", "deskbooktest");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "New rule" })
    .click();
  await page.getByText("Browser test deny", { exact: true }).waitFor();
  await click("Chat");
  await page.getByPlaceholder("Ask Deskbook…").fill("PTO deskbooktest");
  await click("Send");
  await page.getByText("Blocked", { exact: true }).waitFor();
  await click("Traces");
  await page
    .locator(".inbox section")
    .first()
    .getByText("PTO deskbooktest")
    .first()
    .click();
  await page
    .locator(".bubble")
    .first()
    .locator("..")
    .getByRole("button")
    .click();
  await page.getByText("Explicit denial").first().waitFor();
  await page.waitForTimeout(350);
  await snap("trace");
  await page.keyboard.press("Escape");
  await click("Governance");
  await page
    .getByText("Browser test deny", { exact: true })
    .first()
    .locator("..")
    .getByRole("button", { name: "Remove rule" })
    .click();
  await click("Remove");
  await page
    .getByText("Browser test deny", { exact: true })
    .waitFor({ state: "hidden" });
  await click("Chat");
  await page.getByPlaceholder("Ask Deskbook…").fill("How much PTO?");
  await click("Send");
  await page
    .getByText(/20 days/)
    .first()
    .waitFor();
  await click("Knowledge");
  await click("Import Markdown");
  const title = "Sample " + Date.now();
  await page.locator("input[type=file]").setInputFiles({
    name: title + ".md",
    mimeType: "text/markdown",
    buffer: Buffer.from("# Demo\nImport verification"),
  });
  await page.locator("textarea[name=body]").waitFor();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Import Markdown" })
    .click();
  await page.getByText(title, { exact: true }).waitFor();
  await page.getByLabel("Select " + title, { exact: true }).check();
  await click("Delete");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Delete", exact: true })
    .click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  await page
    .locator(".files")
    .getByText(title, { exact: true })
    .waitFor({ state: "hidden" });
  for (const p of ["Members", "Apps", "Overview"]) await click(p);
  await page.setViewportSize({ width: 390, height: 844 });
  await snap("mobile");
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  console.log("Browser checks passed");
} catch (e) {
  await snap("failure");
  throw e;
} finally {
  await browser.close();
}
