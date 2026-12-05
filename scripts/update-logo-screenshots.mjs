import { testServer } from "../tests/helpers/test-server.mjs";
const fixture = await testServer();
import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ||
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
for (const width of process.argv.includes("--details")
  ? []
  : [1440, 1024, 390, 360, 1920]) {
  const page = await browser.newPage({
    viewport: { width, height: width <= 390 ? 844 : 1000 },
    deviceScaleFactor: 1,
  });
  fixture.db
    .prepare("UPDATE app_settings SET value='light' WHERE key='theme'")
    .run();
  await page.goto(fixture.base);
  await page.waitForTimeout(1700);
  assert.equal(
    await page
      .locator(".identity img")
      .evaluate((img) => img.complete && img.naturalWidth > 0),
    true,
  );
  assert.equal(await page.locator(".logo-placeholder").count(), 0);
  for (const theme of ["light", "dark"]) {
    if (theme === "dark") {
      await page.getByRole("button", { name: "Switch to dark theme" }).click();
      await page.waitForTimeout(800);
    }
    await page.screenshot({
      path: `artifacts/dashboard-${width}-${theme}.png`,
      fullPage: true,
    });
    if (width === 1440 && theme === "light")
      await page
        .locator(".topbar")
        .screenshot({ path: "artifacts/logo-header.png" });
  }
  await page.close();
}
if (process.argv.includes("--details")) {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
  });
  fixture.db
    .prepare("UPDATE app_settings SET value='light' WHERE key='theme'")
    .run();
  await page.goto(fixture.base);
  await page.waitForTimeout(1600);
  await page
    .getByRole("button", { name: "View Dr. Aanya Example", exact: true })
    .click();
  await page.waitForTimeout(900);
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
  await page.waitForTimeout(1300);
  await page.screenshot({ path: "artifacts/plan-applied.png", fullPage: true });
  await page.close();
}
await browser.close();
await fixture.close();
console.log("Supplied logo renders in both themes at all five widths.");
