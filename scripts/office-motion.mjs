import { chromium } from "@playwright/test";
import fs from "node:fs/promises";
import { testServer } from "../tests/helpers/test-server.mjs";
const fixture = await testServer();
const browser = await chromium.launch({
  executablePath:
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    recordVideo: {
      dir: "artifacts/office-motion-raw",
      size: { width: 1440, height: 1000 },
    },
  });
  const page = await context.newPage();
  await page.goto(fixture.base);
  await page.waitForTimeout(2000);
  await page
    .getByRole("button", { name: "Register request", exact: true })
    .first()
    .click();
  await page.waitForTimeout(1000);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Close dialog" })
    .click();
  await page
    .locator(".office-request")
    .filter({ hasText: "Conference registration" })
    .click();
  await page.waitForTimeout(1000);
  const review = page.locator(".desktop-review");
  await review
    .getByRole("heading", { name: "Supporting documents" })
    .scrollIntoViewIfNeeded();
  await page.waitForTimeout(1400);
  await review
    .getByRole("button", { name: "Record Dean approval", exact: true })
    .click();
  const dialog = page.getByRole("dialog", {
    name: "Record Dean approval",
    exact: true,
  });
  await dialog
    .getByRole("textbox")
    .fill("DEMO Dean decision reference 2026-54");
  await page.waitForTimeout(1000);
  await dialog
    .getByRole("button", { name: "Record Dean approval", exact: true })
    .click();
  await dialog.waitFor({ state: "hidden" });
  await page.waitForTimeout(1600);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "smooth" }));
  await page.waitForTimeout(1000);
  await page.getByRole("button", { name: "Switch to dark theme" }).click();
  await page.waitForTimeout(1500);
  await page.getByRole("button", { name: "Seed funds", exact: true }).click();
  await page.waitForTimeout(1700);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Close dialog" })
    .click();
  await page.waitForTimeout(500);
  const path = await page.video().path();
  await context.close();
  await fs.copyFile(path, "artifacts/approval-desk-motion.webm");
  console.log("Recorded artifacts/approval-desk-motion.webm");
} finally {
  await browser.close();
  await fixture.close();
}
