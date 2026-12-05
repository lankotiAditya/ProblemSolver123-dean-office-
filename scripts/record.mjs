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
const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  deviceScaleFactor: 1,
  recordVideo: { dir: "artifacts/raw", size: { width: 1440, height: 1000 } },
});
const page = await context.newPage();
fixture.db
  .prepare("UPDATE app_settings SET value='light' WHERE key='theme'")
  .run();
await page.goto(fixture.base);
await page.waitForTimeout(1900);
await page.evaluate(() => {
  const el = document.createElement("div");
  el.id = "record-caption";
  Object.assign(el.style, {
    position: "fixed",
    bottom: "16px",
    left: "50%",
    transform: "translateX(-50%)",
    background: "#152538",
    color: "#f4f7fa",
    padding: "10px 18px",
    borderRadius: "8px",
    font: "500 14px system-ui",
    zIndex: "9999",
    boxShadow: "0 4px 20px #0002",
    pointerEvents: "none",
  });
  document.body.appendChild(el);
});
const caption = async (text) =>
  page.evaluate(
    (t) => (document.getElementById("record-caption").textContent = t),
    text,
  );
await caption("Opening · A situation, a clear next step");
await page.locator(".lab-trigger").click();
await page.getByRole("button", { name: "Replay the opening" }).click();
await page.locator(".lab-trigger").click();
await page.waitForTimeout(1900);
await page.locator("#workload").scrollIntoViewIfNeeded();
await caption("Sort · The same faculty, a different perspective");
await page.getByRole("button", { name: "Sort teaching hours" }).click();
await page.waitForTimeout(1600);
await caption("Faculty detail · Identity travels into the drawer");
await page
  .getByRole("button", { name: "View Dr. Aanya Example", exact: true })
  .click();
await page.waitForTimeout(1900);
await page.keyboard.press("Escape");
await page.waitForTimeout(900);
await page.evaluate(() => scrollTo({ top: 350, behavior: "smooth" }));
await caption("Preview · Ghost markers show a course move before you commit");
await page.locator(".plan-moves button").first().hover();
await page.waitForTimeout(1500);
await page.mouse.move(1000, 400);
await caption("Apply plan · Hours settle, statuses change, the alert clears");
await page
  .locator(".plan-panel")
  .getByRole("button", { name: "Apply plan" })
  .click();
await page.waitForTimeout(700);
await page
  .getByRole("dialog")
  .getByRole("button", { name: "Apply plan", exact: true })
  .click();
await page.waitForTimeout(2000);
await page.evaluate(() => scrollTo({ top: 0, behavior: "smooth" }));
await page.waitForTimeout(1300);
await caption("Research pipeline · Pick up a project and move it forward");
await page.getByRole("tab", { name: "Research pipeline" }).click();
await page.locator(".pipeline").scrollIntoViewIfNeeded();
await page.waitForTimeout(900);
const from = await page.locator(".project").first().boundingBox();
const to = await page.locator(".pipeline-column").nth(1).boundingBox();
await page.mouse.move(from.x + from.width / 2, from.y + 40);
await page.mouse.down();
await page.mouse.move(to.x + to.width / 2, to.y + 100, { steps: 28 });
await page.waitForTimeout(500);
await page.mouse.up();
await page.waitForTimeout(1400);
assert.equal(
  await page.locator(".pipeline-column").nth(0).locator(".project").count(),
  0,
  "Pointer drag must move the project",
);
await caption("Timetable · A clash finds a free slot");
await page.getByRole("tab", { name: "Teaching timetable" }).click();
await page.waitForTimeout(700);
await page.getByRole("button", { name: "Resolve clash", exact: true }).click();
await page.waitForTimeout(1300);
await page.evaluate(() => scrollTo({ top: 0, behavior: "smooth" }));
await page.waitForTimeout(1000);
await caption("Theme · A circular reveal from the toggle");
await page.getByRole("button", { name: "Switch to dark theme" }).click();
await page.waitForTimeout(1500);
await caption("A calmer research desk · Fictional demo data");
await page.waitForTimeout(1600);
await page.evaluate(() => document.getElementById("record-caption").remove());
const video = page.video();
await context.close();
await video.saveAs("artifacts/research-desk-motion.webm");
await browser.close();
await fixture.close();
console.log("Saved artifacts/research-desk-motion.webm");
