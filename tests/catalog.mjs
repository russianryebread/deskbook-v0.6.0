import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const p = await browser.newPage();
p.setDefaultTimeout(10000);
const click = (name) =>
  p.getByRole("button", { name, exact: true }).first().click();
try {
  await p.goto("http://127.0.0.1:8137");
  await p.getByLabel("Email").fill("admin@example.com");
  await p.getByLabel("Password").fill(
    readFileSync("LOGIN.md", "utf8")
      .match(/- password: (.+)/)[1]
      .trim(),
  );
  await click("Sign in");
  await click("Settings");
  await click("Add model");
  await click("OpenRouter");
  await p.getByLabel("Installation name").fill("Example router");
  await click("Continue");
  await p
    .locator("[name=model] option")
    .nth(1)
    .waitFor({ state: "attached", timeout: 30000 });
  const select = p.locator("[name=model]");
  const count = await select.locator("option").count();
  assert(count > 5);
  await select.selectOption({ index: 2 });
  assert(await select.inputValue());
  console.log("OpenRouter options loaded", count - 1);
} catch (e) {
  console.log((await p.locator("body").innerText()).slice(-420));
  throw e;
} finally {
  await browser.close();
}
