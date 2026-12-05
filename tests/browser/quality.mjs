import { testServer } from "../helpers/test-server.mjs";
const fixture = await testServer();
import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import fs from "node:fs/promises";
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ||
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
});
const page = await context.newPage();
fixture.db
  .prepare("UPDATE app_settings SET value='light' WHERE key='theme'")
  .run();
await page.goto(fixture.base);
await page.waitForTimeout(1800);
const accessibility = [];
for (const theme of ["light", "dark"]) {
  if (theme === "dark") {
    await page.getByRole("button", { name: "Switch to dark theme" }).click();
    await page.waitForTimeout(900);
  }
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  accessibility.push({
    theme,
    violations: results.violations.map((v) => ({
      id: v.id,
      impact: v.impact,
      description: v.description,
      nodes: v.nodes.map((n) => ({
        target: n.target,
        summary: n.failureSummary,
      })),
    })),
  });
}
for (const [label, selector] of [
  ["drawer", 'button[aria-label="View Dr. Aanya Example"]'],
  ["dialog", ".quick-actions button.primary"],
  ["palette", ".search-trigger"],
]) {
  await page.locator(selector).click();
  await page.waitForTimeout(900);
  const r = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  accessibility.push({
    theme: "dark " + label,
    violations: r.violations.map((v) => ({
      id: v.id,
      nodes: v.nodes.map((n) => ({
        target: n.target,
        summary: n.failureSummary,
      })),
    })),
  });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(700);
}
const client = await page.context().newCDPSession(page);
await client.send("Tracing.start", {
  categories: "devtools.timeline,blink.user_timing,benchmark",
  transferMode: "ReturnAsStream",
});
await page.evaluate(() => {
  window.__frames = [];
  window.__recording = true;
  let prev = performance.now();
  function frame(t) {
    if (window.__recording) {
      window.__frames.push(t - prev);
      prev = t;
      requestAnimationFrame(frame);
    }
  }
  requestAnimationFrame(frame);
});
await page.getByRole("button", { name: "Sort teaching hours" }).click();
await page.waitForTimeout(1300);
await page.getByRole("button", { name: "Sort teaching hours" }).click();
await page.waitForTimeout(1300);
await page.getByRole("tab", { name: "Research pipeline" }).click();
await page.waitForTimeout(800);
const frames = await page.evaluate(() => {
  window.__recording = false;
  return window.__frames;
});
const sorted = frames.slice(3).sort((a, b) => a - b);
const summary = {
  frames: sorted.length,
  medianFrameMs: sorted[Math.floor(sorted.length * 0.5)],
  p95FrameMs: sorted[Math.floor(sorted.length * 0.95)],
  framesOver25ms: sorted.filter((f) => f > 25).length,
};
const complete = new Promise((r) => client.once("Tracing.tracingComplete", r));
await client.send("Tracing.end");
const { stream } = await complete;
let trace = "";
while (true) {
  const x = await client.send("IO.read", { handle: stream });
  trace += x.data;
  if (x.eof) break;
}
await client.send("IO.close", { handle: stream });
await fs.writeFile("artifacts/trace.json", trace);
await fs.writeFile(
  "artifacts/quality.json",
  JSON.stringify({ accessibility, performance: summary }, null, 2),
);
console.log(JSON.stringify({ accessibility, performance: summary }, null, 2));
await browser.close();
await fixture.close();
