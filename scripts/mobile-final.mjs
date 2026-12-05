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
for (const width of [360, 390]) {
  const page = await browser.newPage({
    viewport: { width, height: 844 },
    deviceScaleFactor: 1,
  });
  fixture.db
    .prepare("UPDATE app_settings SET value='light' WHERE key='theme'")
    .run();
  await page.goto(fixture.base);
  await page.waitForTimeout(1600);
  assert.equal(
    await page.getByRole("combobox", { name: "Academic term" }).isVisible(),
    true,
  );
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth),
    width,
  );
  for (const theme of ["light", "dark"]) {
    if (theme === "dark") {
      await page.getByRole("button", { name: "Switch to dark theme" }).click();
      await page.waitForTimeout(800);
    }
    await page.screenshot({
      path: `artifacts/dashboard-${width}-${theme}.png`,
      fullPage: true,
    });
  }
  await page.close();
}
await browser.close();
await fixture.close();
console.log("Final mobile term selector: visible, no overflow at 360/390px");
