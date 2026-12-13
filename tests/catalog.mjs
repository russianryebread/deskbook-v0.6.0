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
  const name = "Router " + Date.now();
  await p.getByLabel("Installation name").fill(name);
  await click("Continue");
  const select = p.locator("[name=model]");
  await select.click();
  await p.getByRole("option").first().waitFor({ timeout: 30000 });
  const count = await p.getByRole("option").count();
  assert(count > 5);
  const first = p.getByRole("option").first();
  const id = await first.locator("p").innerText();
  await select.fill(id.split("/")[0]);
  assert((await p.getByRole("option").count()) < count);
  await first.click();
  assert.equal(await select.inputValue(), id);
  const custom = "my-provider/private-" + Date.now();
  await select.fill(custom);
  await p.route("**/api/openrouter-models", (r) =>
    r.fulfill({ status: 503, json: { error: "offline" } }),
  );
  await click("Refresh models");
  await p.getByText(/Catalog unavailable/).waitFor();
  assert.equal(await select.inputValue(), custom);
  await p.route("**/api/openrouter-models", (r) =>
    r.fulfill({ json: { models: [] } }),
  );
  await click("Refresh models");
  await p.getByText(/No models returned/).waitFor();
  assert.equal(await select.inputValue(), custom);
  await click("Continue");
  await click("Continue");
  await click("Save draft");
  await p.getByText(name, { exact: true }).waitFor();
  await p.getByText(custom, { exact: false }).first().waitFor();
  console.log(
    "OpenRouter live options, filter, offline, empty and saved manual ID passed",
    count,
  );
} catch (e) {
  console.log((await p.locator("body").innerText()).slice(-420));
  throw e;
} finally {
  await browser.close();
}
