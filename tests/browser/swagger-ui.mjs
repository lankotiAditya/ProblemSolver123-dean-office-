import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { testServer } from "../helpers/test-server.mjs";
const fixture = await testServer();
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ||
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
  });
  const errors = [],
    external = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => {
    if (!r.url().startsWith(fixture.base)) external.push(r.url());
  });
  await page.goto(fixture.base + "/api/docs");
  await page.locator(".opblock").last().waitFor();
  assert.ok((await page.locator(".opblock").count()) >= 40);
  const health = page
    .locator(".opblock")
    .filter({ has: page.locator('[data-path="/api/health"]') });
  await health.locator(".opblock-summary").click();
  await health.getByRole("button", { name: "Try it out", exact: true }).click();
  await health.getByRole("button", { name: "Execute", exact: true }).click();
  await health.locator(".responses-inner .live-responses-table").waitFor();
  assert.match(
    await health.locator(".live-responses-table").innerText(),
    /SQLite/,
  );
  await page.screenshot({ path: "artifacts/swagger-ui-desktop.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "artifacts/swagger-ui-mobile.png" });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    "No horizontal page overflow on mobile",
  );
  assert.deepEqual(errors, []);
  assert.deepEqual(external, []);
  console.log(
    "Swagger UI rendered all endpoints, executed GET /api/health and loaded only same-origin resources; desktop/mobile checks passed.",
  );
} finally {
  await browser.close();
  await fixture.close();
}
