import { testServer } from "../helpers/test-server.mjs";
const fixture = await testServer();
import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ||
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
const errors = [];
const results = [];
for (const width of [1440, 1024, 390, 360, 1920]) {
  const page = await browser.newPage({
    viewport: { width, height: width === 390 ? 844 : 1000 },
    deviceScaleFactor: 1,
  });
  page.on("pageerror", (e) => errors.push(e.message));
  fixture.db
    .prepare("UPDATE app_settings SET value='light' WHERE key='theme'")
    .run();
  await page.goto(fixture.base+"/?workspace=faculty");
  await page.waitForTimeout(1800);
  for (const theme of ["light", "dark"]) {
    if (theme === "dark") {
      await page.getByRole("button", { name: "Switch to dark theme" }).click();
      await page.waitForTimeout(800);
    }
    assert.equal(await page.locator(".faculty-row").count(), 10);
    const dimensions = await page.evaluate(() => ({
      width: innerWidth,
      scroll: document.documentElement.scrollWidth,
    }));
    assert.ok(
      dimensions.scroll <= width,
      `Overflow at ${width} ${theme}: ${dimensions.scroll}`,
    );
    await page.screenshot({
      path: `artifacts/dashboard-${width}-${theme}.png`,
      fullPage: true,
    });
    results.push(`${width}px ${theme}: 10 rows, no horizontal page overflow`);
  }
  await page.close();
}
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
page.on("pageerror", (e) => errors.push(e.message));
fixture.db
  .prepare("UPDATE app_settings SET value='light' WHERE key='theme'")
  .run();
await page.goto(fixture.base+"/?workspace=faculty");
await page.waitForTimeout(1600);
await page.getByRole("button", { name: "Over norm 3", exact: false }).click();
await page.waitForFunction(
  () => document.querySelectorAll(".faculty-row").length === 3,
);
assert.equal(await page.locator(".faculty-row").count(), 3);
await page.getByRole("button", { name: "All 10", exact: false }).click();
await page.waitForTimeout(700);
await page.getByRole("button", { name: "Sort teaching hours" }).click();
await page.waitForTimeout(800);
assert.match(await page.locator(".faculty-person").first().innerText(), /Neel/);
await page
  .getByRole("button", { name: "View Dr. Aanya Example", exact: true })
  .click();
await page.waitForTimeout(800);
assert.equal(await page.locator(".drawer").evaluate((e) => e.open), true);
await page.screenshot({ path: "artifacts/faculty-drawer.png" });
await page.keyboard.press("Escape");
await page.waitForTimeout(700);
await page
  .locator(".quick-actions")
  .getByRole("button", { name: "Apply plan", exact: true })
  .click();
await page
  .getByRole("dialog")
  .getByRole("button", { name: "Apply plan", exact: true })
  .click();
await page.waitForTimeout(1000);
assert.equal(await page.locator(".faculty-row .balanced").count(), 10);
assert.match(await page.locator("h1").innerText(), /within/);
await page.screenshot({ path: "artifacts/plan-applied.png", fullPage: true });
await page
  .locator(".quick-actions")
  .getByRole("button", { name: "Undo plan" })
  .click();
await page.waitForTimeout(800);
assert.equal(await page.locator(".faculty-row .over").count(), 3);
await page.getByRole("button", { name: "Resolve clash", exact: true }).click();
await page.waitForTimeout(700);
assert.equal(await page.locator(".session.clash").count(), 0);
await page.getByRole("tab", { name: "Research pipeline" }).click();
await page.waitForTimeout(700);
const card = page.locator(".project").first();
await card.focus();
await page.keyboard.press("ArrowRight");
await page.waitForTimeout(600);
assert.equal(
  await page.locator(".pipeline-column").nth(0).locator(".project").count(),
  0,
);
await page.keyboard.press("Meta+k");
await page.waitForTimeout(500);
await page.getByRole("textbox", { name: "Search commands" }).fill("Mira");
assert.equal(await page.locator(".palette").getByRole("option").count(), 1);
await page.keyboard.press("Escape");
await page
  .locator(".quick-actions")
  .getByRole("button", { name: "Assign course" })
  .click();
await page.getByRole("dialog").locator("select").selectOption("8");
await page.getByRole("spinbutton").fill("12");
assert.match(await page.locator(".dialog-preview").innerText(), /84 h → 96 h/);
await page
  .getByRole("dialog")
  .getByRole("button", { name: "Assign course", exact: true })
  .click();
await page.waitForTimeout(600);
assert.match(
  await page.locator("#faculty-8 .hours.teaching").getAttribute("class"),
  /teaching/,
);
await page
  .locator(".quick-actions")
  .getByRole("button", { name: "Add project", exact: true })
  .click();
await page
  .getByRole("dialog")
  .locator("input")
  .fill("Fictional study in research capacity");
await page
  .getByRole("dialog")
  .getByRole("button", { name: "Add project", exact: true })
  .click();
await page.waitForTimeout(700);
assert.equal(await page.locator(".project").count(), 7);
await page
  .locator(".quick-actions")
  .getByRole("button", { name: "Approve research leave", exact: true })
  .click();
assert.equal(
  await page.getByRole("dialog").locator("select").inputValue(),
  "5",
);
await page
  .getByRole("dialog")
  .getByRole("button", { name: "Approve research leave", exact: true })
  .click();
await page.waitForTimeout(700);
await page
  .locator(".quick-actions")
  .getByRole("button", { name: "Export report", exact: true })
  .click();
const downloadEvent = page.waitForEvent("download");
await page
  .getByRole("dialog")
  .getByRole("button", { name: "Export report", exact: true })
  .click();
const download = await downloadEvent;
assert.equal(download.suggestedFilename(), "fictional-workload-report.csv");
await page.locator(".lab-trigger").click();
await page.getByRole("checkbox", { name: "Reduced motion" }).check();
assert.equal(await page.locator("html").getAttribute("data-motion"), "reduced");
await page.locator(".lab-trigger").click();
results.push(
  "Interactions: filters, sort, drawer, apply/undo, clash resolution, keyboard project move, command search, live course preview passed",
);
await fs.writeFile(
  "artifacts/verification.json",
  JSON.stringify({ results, errors }, null, 2),
);
console.log(results.join("\n"));
console.log("Page errors:", errors);
assert.equal(errors.length, 0);
await browser.close();
await fixture.close();
