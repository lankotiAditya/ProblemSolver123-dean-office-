import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { testServer } from "../helpers/test-server.mjs";
const fixture = await testServer();
const keep = new Set([
  "schema_migrations",
  "institutions",
  "departments",
  "academic_terms",
  "rooms",
  "research_stages",
  "rebalance_plans",
  "app_settings",
]);
fixture.db.exec("BEGIN; PRAGMA defer_foreign_keys=ON");
for (const row of fixture.db
  .prepare(
    "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY rowid DESC",
  )
  .all())
  if (!keep.has(row.name)) fixture.db.exec(`DELETE FROM "${row.name}"`);
fixture.db.exec("COMMIT");
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ||
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(fixture.base+"/?workspace=faculty");
  await page
    .getByRole("heading", { name: "Add your first faculty member to begin." })
    .waitFor();
  await page
    .getByRole("button", { name: "Manage records", exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: "Manage records" });
  await dialog
    .locator(".records-search")
    .getByRole("button", { name: "Add faculty member" })
    .click();
  const editor = dialog.locator(".record-editor");
  await editor
    .getByLabel("Faculty name", { exact: true })
    .fill("Dr. First Demo");
  await editor
    .getByRole("button", { name: "Add faculty member", exact: true })
    .click();
  await dialog
    .locator(".records-footer")
    .getByRole("status")
    .filter({ hasText: "Faculty added" })
    .waitFor();
  await dialog.getByRole("button", { name: "Close record manager" }).click();
  await page.reload();
  await page.locator(".faculty-row").waitFor();
  assert.equal(await page.locator(".faculty-row").count(), 1);
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth),
    390,
  );
  assert.deepEqual(errors, []);
  console.log(
    "Empty roster renders and its first faculty profile saves and survives reload at 390px.",
  );
} finally {
  await browser.close();
  await fixture.close();
}
