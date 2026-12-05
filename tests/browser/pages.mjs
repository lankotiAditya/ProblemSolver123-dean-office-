import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
const prefix = "/ProblemSolver123-dean-office-/",
  root = resolve("dist");
const server = createServer(async (req, res) => {
  try {
    const path = new URL(req.url, "http://localhost").pathname;
    if (!path.startsWith(prefix)) throw Error("outside demo");
    const file = resolve(root, path.slice(prefix.length) || "index.html");
    if (!file.startsWith(root + sep)) throw Error("outside build");
    const bytes = await readFile(file);
    res.writeHead(200, {
      "Content-Type":
        {
          ".html": "text/html",
          ".js": "text/javascript",
          ".css": "text/css",
          ".wasm": "application/wasm",
          ".webp": "image/webp",
        }[extname(file)] || "application/octet-stream",
    });
    res.end(bytes);
  } catch {
    res.writeHead(404);
    res.end("Not found — no API server exists in this test");
  }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}` + prefix;
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ||
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
try {
  const context = await browser.newContext({
      viewport: { width: 1440, height: 1100 },
    }),
    page = await context.newPage(),
    errors = [],
    apiRequests = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => {
    if (new URL(r.url()).pathname.startsWith("/api/"))
      apiRequests.push(r.url());
  });
  await page.goto(base);
  await page.locator(".office-request").last().waitFor();
  assert.equal(await page.locator(".office-request").count(), 7);
  assert.ok(
    await page
      .locator("img")
      .first()
      .evaluate((el) => el.naturalWidth > 0),
  );
  await page.getByText("Free interactive demo", { exact: false }).waitFor();
  await page
    .getByRole("button", { name: "Register request", exact: true })
    .first()
    .click();
  const modal = page.getByRole("dialog", {
    name: "Register request",
    exact: true,
  });
  await modal
    .getByLabel("Subject", { exact: true })
    .fill("Fictional Pages Demo books");
  await modal.getByLabel("Branch", { exact: true }).selectOption("3");
  await modal
    .getByLabel("Request type", { exact: true })
    .selectOption("Books and resources");
  await modal
    .getByLabel("Requester", { exact: true })
    .fill("Pages Demo coordinator");
  await modal.getByLabel("Amount requested").fill("1500");
  await modal
    .getByLabel("Email or source reference")
    .fill("pages-demo@example.invalid");
  await modal
    .getByLabel("Original email text")
    .fill("Fictional request from the free browser demo.");
  await modal
    .getByRole("button", { name: "Register request", exact: true })
    .click();
  await modal.waitFor({ state: "hidden" });
  const review = page.locator(".desktop-review");
  await review
    .getByRole("heading", { name: "Fictional Pages Demo books" })
    .waitFor();
  await review
    .getByRole("button", { name: "Check email-body.txt", exact: true })
    .click();
  await review.getByText("Checked by office", { exact: true }).waitFor();
  await review
    .getByRole("button", { name: "Mark ready for Dean", exact: true })
    .click();
  await review
    .getByRole("button", { name: "Record Dean approval", exact: true })
    .waitFor();
  await review
    .getByRole("button", { name: "Record Dean approval", exact: true })
    .click();
  const approval = page.getByRole("dialog", {
    name: "Record Dean approval",
    exact: true,
  });
  await approval
    .getByRole("textbox")
    .fill("Fictional Pages approval reference");
  await approval
    .getByRole("button", { name: "Record Dean approval", exact: true })
    .click();
  await approval.waitFor({ state: "hidden" });
  await review.getByText("Approved", { exact: true }).first().waitFor();
  await page.reload();
  await page
    .locator(".office-request")
    .filter({ hasText: "Fictional Pages Demo books" })
    .click();
  await review.getByText("Approved", { exact: true }).first().waitFor();
  await page.getByRole("button", { name: "All requests", exact: true }).click();
  await page
    .locator(".office-request")
    .filter({ hasText: "payment proof needed" })
    .click();
  await review.getByRole("button", { name: "Add document" }).click();
  const upload = page.getByRole("dialog", {
    name: "Add document",
    exact: true,
  });
  await upload.getByLabel("Document category").selectOption("Payment proof");
  await upload
    .locator("input[type=file]")
    .setInputFiles({
      name: "pages-proof.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("FICTIONAL Pages proof"),
    });
  await upload
    .getByRole("button", { name: "Save document", exact: true })
    .click();
  await upload.waitFor({ state: "hidden" });
  await review
    .getByRole("button", { name: "Check pages-proof.txt", exact: true })
    .click();
  await review.getByRole("button", { name: /pages-proof.txt.*v1/ }).click();
  await page
    .getByRole("dialog", { name: "Payment proof · version 1" })
    .getByText("FICTIONAL Pages proof")
    .waitFor();
  await page.keyboard.press("Escape");
  await page.goto(base + "?manage=faculty");
  const manager = page.getByRole("dialog", { name: "Manage records" });
  await manager.locator(".record-list-item").last().waitFor();
  await manager
    .locator(".records-search")
    .getByRole("button", { name: "Add faculty member", exact: true })
    .click();
  await manager
    .getByLabel("Faculty name", { exact: true })
    .fill("Dr. Browser Demo");
  await manager.getByLabel("Department", { exact: true }).selectOption("1");
  await manager.getByLabel("Research hours this term").fill("100");
  await manager
    .locator(".record-editor")
    .getByRole("button", { name: "Add faculty member", exact: true })
    .click();
  await manager
    .getByRole("status")
    .filter({ hasText: "Faculty added" })
    .waitFor();
  await page.reload();
  await manager
    .locator(".record-list-item")
    .filter({ hasText: "Dr. Browser Demo" })
    .waitFor();
  await page.keyboard.press("Escape");
  const fresh = await browser.newContext();
  const visitor = await fresh.newPage();
  await visitor.goto(base);
  await visitor.locator(".office-request").last().waitFor();
  assert.equal(
    await visitor
      .locator(".office-request")
      .filter({ hasText: "Fictional Pages Demo books" })
      .count(),
    0,
  );
  await fresh.close();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "artifacts/pages-demo-mobile.png" });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  assert.deepEqual(errors, []);
  assert.deepEqual(apiRequests, []);
  console.log(
    "Static Pages demo passed: seeded SQLite, approval rules, document upload/preview, faculty CRUD, reload persistence, isolated visitors, logo/base paths and mobile layout. No backend HTTP requests.",
  );
  await context.close();
} catch (e) {
  console.error(e);
  throw e;
} finally {
  await browser.close();
  await new Promise((r) => server.close(r));
}
