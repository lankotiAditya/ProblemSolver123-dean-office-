import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { testServer } from "../helpers/test-server.mjs";
const fixture = await testServer();
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ||
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(fixture.base+"/?workspace=faculty");
  await page.locator(".faculty-row").last().waitFor();
  await page.waitForTimeout(1000);
  await page
    .locator(".quick-actions")
    .getByRole("button", { name: "Apply plan", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Apply plan", exact: true })
    .click();
  await page.waitForFunction(
    () => document.querySelectorAll(".faculty-row .balanced").length === 10,
  );
  await page.reload();
  await page
    .getByRole("button", { name: "Undo plan", exact: true })
    .first()
    .waitFor();
  assert.equal(await page.locator(".faculty-row .balanced").count(), 10);
  await page.getByRole("button", { name: /View database/ }).click();
  const inspector = page.getByRole("dialog", { name: "Database tables" });
  await inspector
    .getByRole("heading", { name: "faculty", exact: true })
    .waitFor();
  await inspector.locator("nav button").last().waitFor();
  assert.equal(await inspector.locator("nav button").count(), 32);
  await inspector.locator("tbody tr").last().waitFor();
  assert.equal(await inspector.locator("tbody tr").count(), 10);
  await inspector.evaluate(async (el) => {
    await Promise.all(
      el.getAnimations().map((a) => a.finished.catch(() => {})),
    );
  });
  await page.screenshot({ path: "artifacts/database-inspector-light.png" });
  const auditLight = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  assert.deepEqual(
    auditLight.violations.map((v) => ({
      id: v.id,
      nodes: v.nodes.map((n) => n.target),
    })),
    [],
  );
  await inspector
    .locator("nav button")
    .filter({ hasText: /^publications/ })
    .click();
  await page.waitForFunction(
    () =>
      document.querySelector(".database-content h3")?.textContent ===
        "publications" &&
      document.querySelectorAll(".database-content tbody tr").length === 25,
  );
  await inspector.getByRole("button", { name: "Next database page" }).click();
  await inspector.locator("tbody tr").last().waitFor();
  assert.equal(await inspector.locator("tbody tr").count(), 25);
  await inspector.getByRole("button", { name: "Undo latest change" }).click();
  await page.waitForFunction(
    () => document.querySelectorAll(".faculty-row .over").length === 3,
  );
  await inspector
    .getByRole("button", { name: "Close database tables" })
    .click();
  await page.waitForTimeout(400);
  await page.reload();
  await page.locator(".faculty-row").last().waitFor();
  assert.equal(await page.locator(".faculty-row .over").count(), 3);
  await page.getByRole("button", { name: "Switch to dark theme" }).click();
  await page.waitForTimeout(800);
  await page.getByRole("button", { name: /View database/ }).click();
  await inspector.locator("tbody tr").last().waitFor();
  await inspector.evaluate(async (el) => {
    await Promise.all(
      el.getAnimations().map((a) => a.finished.catch(() => {})),
    );
  });
  await page.screenshot({ path: "artifacts/database-inspector-dark.png" });
  const auditDark = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  assert.deepEqual(
    auditDark.violations.map((v) => v.id),
    [],
  );
  await inspector
    .getByRole("button", { name: "Close database tables" })
    .click();
  await page.waitForTimeout(400);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: /View database/ }).click();
  await inspector.getByRole("heading", { name: "Database tables" }).waitFor();
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth),
    390,
  );
  await inspector.evaluate(async (el) => {
    await Promise.all(
      el.getAnimations().map((a) => a.finished.catch(() => {})),
    );
  });
  await page.screenshot({ path: "artifacts/database-inspector-mobile.png" });
  const auditMobile = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  assert.deepEqual(
    auditMobile.violations.map((v) => v.id),
    [],
  );
  assert.equal(errors.length, 0);
  await fs.writeFile(
    "artifacts/persistence-verification.json",
    JSON.stringify(
      {
        checks: [
          "Plan persists across browser reload",
          "Undo persists across browser reload",
          "All 32 tables visible",
          "Faculty records loaded from SQLite",
          "Publication rows paginated",
          "Inspector has no horizontal page overflow at 390px",
          "Zero automated WCAG A/AA violations in light, dark and mobile inspector",
        ],
        errors,
      },
      null,
      2,
    ),
  );
  console.log(
    "Persistence, table browser, pagination and inspector accessibility checks passed.",
  );
} finally {
  await browser.close();
  await fixture.close();
}
