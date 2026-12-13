import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1360, height: 900 } });
page.setDefaultTimeout(10000);
const origin = process.env.DESK_TEST_URL || "http://127.0.0.1:8000";
const clickNav = (name) =>
  page.locator("aside").getByRole("button", { name, exact: true }).click();
const hash = () => page.evaluate(() => location.hash);
try {
  await page.goto(origin);
  await page.getByLabel("Email", { exact: true }).fill("admin@example.com");
  await page.getByLabel("Password", { exact: true }).fill(
    readFileSync("LOGIN.md", "utf8")
      .match(/- password: (.+)/)[1]
      .trim(),
  );
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByText("Recent traces").waitFor();
  for (const name of [
    "Chat",
    "Knowledge",
    "Governance",
    "Apps",
    "Members",
    "Settings",
    "Overview",
  ]) {
    await clickNav(name);
    await page.waitForURL(new RegExp("#/" + name.toLowerCase() + "/?$"));
    await page.reload();
    await page.getByRole("heading", { name, exact: true }).first().waitFor();
  }
  await clickNav("Traces");
  const conversation = page
    .getByRole("region", { name: "Conversations" })
    .locator("button")
    .first();
  await conversation.click();
  await page.waitForURL(/#\/traces\/\d+$/);
  const trace = await hash();
  await page.reload();
  await page
    .getByRole("region", { name: "Conversation", exact: true })
    .locator(".panel")
    .first()
    .click();
  await page.waitForURL(/#\/traces\/\d+\/details$/);
  const details = await hash();
  await page.getByText("Decision details").waitFor();
  await page.reload();
  await page.getByText("Decision details").waitFor();
  await page.goBack();
  assert.equal(await hash(), trace);
  await page.goForward();
  assert.equal(await hash(), details);
  await page.getByText("Decision details").waitFor();
  const detailsPanel = page.getByRole("complementary", {
    name: "Response trace",
  });
  const resize = page.getByRole("separator", { name: "Resize response trace" });
  const before = Number(await resize.getAttribute("aria-valuenow"));
  await resize.focus();
  await page.keyboard.press("ArrowLeft");
  assert.equal(Number(await resize.getAttribute("aria-valuenow")), before + 20);
  await detailsPanel.getByRole("button", { name: "Overlay" }).click();
  assert.ok(await page.locator(".inbox.details-overlay").count());
  await detailsPanel.getByRole("button", { name: "Dock" }).click();
  assert.equal(await page.locator(".inbox.details-overlay").count(), 0);
  await page.keyboard.press("Escape");
  await detailsPanel.waitFor({ state: "hidden" });
  assert.equal(await hash(), details.replace(/\/details$/, ""));
  const sample = await page.evaluate(async () => {
    const response = await fetch("/api/state", {
      headers: { Authorization: "Bearer " + sessionStorage.token },
    });
    return (await response.json()).events[0];
  });
  const longQuery = "A very long trace query ".repeat(70);
  await page.route("**/api/trace", async (route) => {
    const { id } = route.request().postDataJSON();
    if (String(id) === "999999999")
      await route.fulfill({
        json: { ...sample, id: 999999999, query: longQuery },
      });
    else
      await route.fulfill({ status: 404, json: { error: "Trace not found" } });
  });
  await page.evaluate(() => {
    location.hash = "#/traces/999999999/details";
  });
  const longHeading = detailsPanel.locator(".trace-details-heading p");
  await longHeading.waitFor();
  assert.equal(await longHeading.getAttribute("title"), longQuery);
  const dimensions = await longHeading.evaluate((el) => ({
    height: el.getBoundingClientRect().height,
    lineHeight: parseFloat(getComputedStyle(el).lineHeight),
  }));
  assert.ok(dimensions.height <= dimensions.lineHeight * 2 + 1);
  await detailsPanel.getByText("Decision details").waitFor();
  await page.evaluate(() => {
    location.hash = "#/traces/999999998/details";
  });
  await page.getByRole("alert").waitFor();
  assert.equal(await page.getByRole("alert").textContent(), "Trace not found");
  assert.equal(
    await page
      .getByRole("region", { name: "Conversation", exact: true })
      .locator(".panel")
      .count(),
    0,
  );
  assert.equal(await detailsPanel.count(), 0);
  console.log("Page, trace and responsive detail routes passed");
} finally {
  await browser.close();
}
