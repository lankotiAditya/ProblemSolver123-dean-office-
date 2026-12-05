import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { testServer } from "../helpers/test-server.mjs";
const fixture = await testServer();
const browser = await chromium.launch({
  executablePath:
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
const results = { layouts: [], actions: [], errors: [] };
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1100 },
    recordVideo: {
      dir: "artifacts/office-video",
      size: { width: 1440, height: 1000 },
    },
  });
  const page = await context.newPage();
  page.on("pageerror", (e) => results.errors.push(e.message));
  await page.goto(fixture.base);
  await page.locator(".office-request").last().waitFor();
  await page.waitForTimeout(1600);
  for (const theme of ["light", "dark"])
    for (const width of [1440, 1024, 390]) {
      await page.setViewportSize({ width, height: 1100 });
      await page.evaluate(
        (t) => (document.documentElement.dataset.theme = t),
        theme,
      );
      await page.waitForTimeout(500);
      await page.screenshot({
        path: `artifacts/approval-desk-${theme}-${width}.png`,
        fullPage: true,
      });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      );
      assert.equal(overflow, false, `overflow ${theme} ${width}`);
      const accessibility = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze();
      results.layouts.push({
        theme,
        width,
        violations: accessibility.violations.map((v) => ({
          id: v.id,
          nodes: v.nodes.map((n) => n.target),
        })),
      });
    }
  console.log("Layout checks", JSON.stringify(results.layouts));
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.evaluate(() => (document.documentElement.dataset.theme = "light"));
  const review = page.locator(".desktop-review");
  await page
    .locator(".office-request")
    .filter({ hasText: "Conference registration" })
    .click();
  await review
    .getByRole("button", { name: "Record Dean approval", exact: true })
    .click();
  let dialog = page.getByRole("dialog", {
    name: "Record Dean approval",
    exact: true,
  });
  await dialog
    .getByRole("textbox")
    .fill("DEMO approval recorded for interface verification");
  await dialog
    .getByRole("button", { name: "Record Dean approval", exact: true })
    .click();
  await dialog.waitFor({ state: "hidden" });
  await review.getByText("Approved", { exact: true }).waitFor();
  results.actions.push("Dean approval saved");
  await review
    .getByRole("button", { name: "Forward to Finance", exact: true })
    .click();
  dialog = page.getByRole("dialog", {
    name: "Forward to Finance",
    exact: true,
  });
  await dialog.getByRole("textbox").fill("DEMO Finance register 54");
  await dialog
    .getByRole("button", { name: "Forward to Finance", exact: true })
    .click();
  await dialog.waitFor({ state: "hidden" });
  await review.getByText("With Finance", { exact: true }).first().waitFor();
  results.actions.push("Finance handoff saved");
  await review
    .getByRole("button", { name: "Record payment confirmation" })
    .click();
  dialog = page.getByRole("dialog", { name: "Record completion", exact: true });
  await dialog.getByRole("textbox").fill("DEMO paid reference UI-01");
  await dialog
    .getByRole("button", { name: "Record completion", exact: true })
    .click();
  await dialog.waitFor({ state: "hidden" });
  assert.equal(
    fixture.db
      .prepare(
        "SELECT status FROM office_requests WHERE subject='Conference registration reimbursement' AND term_id=1",
      )
      .get().status,
    "Completed",
  );
  results.actions.push("Payment confirmation persisted to seed ledger");
  await page
    .getByRole("button", { name: "Register request", exact: true })
    .first()
    .click();
  dialog = page.getByRole("dialog", { name: "Register request", exact: true });
  await page.waitForTimeout(650);
  const intakeAxe = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  results.layouts.push({
    theme: "light",
    width: 1440,
    intake: true,
    violations: intakeAxe.violations.map((v) => ({
      id: v.id,
      nodes: v.nodes.map((n) => n.target),
    })),
  });
  await dialog
    .getByLabel("Subject", { exact: true })
    .fill("Demo MDP books from email");
  await dialog.getByLabel("Branch", { exact: true }).selectOption("3");
  await dialog
    .getByLabel("Request type", { exact: true })
    .selectOption("Books and resources");
  await dialog
    .getByLabel("Requester", { exact: true })
    .fill("Demo executive coordinator");
  await dialog.getByLabel("Amount requested").fill("12500");
  await dialog.getByLabel("Email or source reference").fill("DEMO email 001");
  await dialog
    .getByLabel("Original email text")
    .fill(
      "FICTIONAL request for management books for a demo executive cohort.",
    );
  await dialog
    .getByRole("button", { name: "Register request", exact: true })
    .click();
  await dialog.waitFor({ state: "hidden" });
  await review
    .getByRole("heading", { name: "Demo MDP books from email" })
    .waitFor();
  results.actions.push("Email request and original text saved");
  await review
    .getByRole("button", { name: "Check email-body.txt", exact: true })
    .click();
  await review.getByText("Checked by office", { exact: true }).waitFor();
  await review
    .getByRole("button", { name: "Mark ready for Dean", exact: true })
    .click();
  await review.getByText("Ready for Dean", { exact: true }).first().waitFor();
  await review
    .getByRole("button", { name: "Forward to Director", exact: true })
    .click();
  dialog = page.getByRole("dialog", {
    name: "Forward to Director",
    exact: true,
  });
  await dialog.getByRole("textbox").fill("DEMO routed to Director register 02");
  await dialog
    .getByRole("button", { name: "Forward to Director", exact: true })
    .click();
  await dialog.waitFor({ state: "hidden" });
  await review.getByText("With Director", { exact: true }).first().waitFor();
  results.actions.push("Checked digital email routed to Director");
  await page.reload();
  await page.locator(".office-request").first().waitFor();
  await page.getByRole("button", { name: "With others", exact: true }).click();
  await page
    .locator(".office-request")
    .filter({ hasText: "Demo MDP books from email" })
    .click();
  await review.getByText("With Director", { exact: true }).first().waitFor();
  results.actions.push("Request and routing survived reload");
  await page.screenshot({
    path: "artifacts/approval-desk-director.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "All requests", exact: true }).click();
  await page
    .locator(".office-request")
    .filter({ hasText: "payment proof needed" })
    .click();
  await review.getByRole("button", { name: "Add document" }).click();
  dialog = page.getByRole("dialog", { name: "Add document", exact: true });
  await dialog.getByLabel("Document category").selectOption("Payment proof");
  await dialog.locator("input[type=file]").setInputFiles({
    name: "demo-proof.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("FICTIONAL payment proof for UI test"),
  });
  await dialog
    .getByRole("button", { name: "Save document", exact: true })
    .click();
  await dialog.waitFor({ state: "hidden" });
  await review
    .getByRole("button", { name: "Check demo-proof.txt", exact: true })
    .click();
  results.actions.push("Uploaded and checked payment proof");
  await review
    .getByRole("button", { name: /demo-proof.txt.*v1/ })
    .first()
    .click();
  dialog = page.getByRole("dialog", { name: "Payment proof · version 1" });
  await dialog.getByText("FICTIONAL payment proof for UI test").waitFor();
  await page.screenshot({ path: "artifacts/approval-desk-document.png" });
  await dialog.getByRole("button", { name: "Close preview" }).click();
  results.actions.push("Original attachment preview");
  await page.getByRole("button", { name: "Seed funds", exact: true }).click();
  dialog = page.getByRole("dialog", { name: "Faculty seed funds" });
  await dialog.getByRole("heading", { name: "Faculty seed funds" }).waitFor();
  await page.screenshot({ path: "artifacts/approval-desk-funds.png" });
  await dialog.getByRole("button", { name: "Close dialog" }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator(".office-request").first().click();
  dialog = page.locator(".mobile-review dialog");
  await dialog.waitFor();
  await page.waitForTimeout(650);
  const mobileAxe = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  results.layouts.push({
    theme: "light",
    width: 390,
    review: true,
    violations: mobileAxe.violations.map((v) => ({
      id: v.id,
      nodes: v.nodes.map((n) => n.target),
    })),
  });
  await page.screenshot({ path: "artifacts/approval-desk-mobile-review.png" });
  await dialog.getByRole("button", { name: "Close dialog" }).click();
  assert.deepEqual(results.errors, []);
  assert.ok(
    results.layouts.every((l) => l.violations.length === 0),
    "Accessibility checks must pass",
  );
  await context.close();
  console.log(JSON.stringify(results, null, 2));
  await fs.writeFile(
    "artifacts/office-verification.json",
    JSON.stringify(results, null, 2),
  );
} catch (e) {
  console.log(JSON.stringify(results, null, 2));
  await fs.writeFile(
    "artifacts/office-verification.json",
    JSON.stringify(results, null, 2),
  );
  throw e;
} finally {
  await browser.close();
  await fixture.close();
}
