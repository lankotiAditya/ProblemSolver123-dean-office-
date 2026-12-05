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
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
  });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Performance.enable");
  await page.goto(fixture.base);
  await page.locator(".office-request").last().waitFor();
  await page.waitForTimeout(1600);
  await page.evaluate(() => {
    window.__frames = [];
    window.__running = true;
    let last = performance.now();
    function frame(t) {
      window.__frames.push(t - last);
      last = t;
      if (window.__running) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  });
  const finished = new Promise((r) => cdp.once("Tracing.tracingComplete", r));
  await cdp.send("Tracing.start", {
    categories: "devtools.timeline,blink.user_timing",
    transferMode: "ReturnAsStream",
  });
  await page.getByRole("button", { name: "With others", exact: true }).click();
  await page.waitForTimeout(700);
  await page
    .getByRole("button", { name: "For action", exact: false })
    .first()
    .click();
  await page.waitForTimeout(700);
  await page
    .locator(".office-request")
    .filter({ hasText: "Conference registration" })
    .click();
  await page.waitForTimeout(700);
  await page.getByRole("button", { name: "Switch to dark theme" }).click();
  await page.waitForTimeout(900);
  const frames = await page.evaluate(() => {
    window.__running = false;
    return window.__frames.slice(2);
  });
  await cdp.send("Tracing.end");
  const { stream } = await finished;
  let trace = "";
  while (true) {
    const chunk = await cdp.send("IO.read", { handle: stream });
    trace += chunk.data;
    if (chunk.eof) break;
  }
  await cdp.send("IO.close", { handle: stream });
  await fs.writeFile("artifacts/approval-performance-trace.json", trace);
  const events = JSON.parse(trace).traceEvents;
  const durations = events
    .filter(
      (e) => e.ph === "X" && ["Layout", "UpdateLayoutTree"].includes(e.name),
    )
    .map((e) => ({ name: e.name, ms: e.dur / 1000 }));
  const sorted = [...frames].sort((a, b) => a - b);
  const result = {
    viewport: "1440 × 1000",
    actions: [
      "Filter out rows",
      "Restore rows",
      "Select reimbursement",
      "Circular theme reveal",
    ],
    sampledFrames: frames.length,
    medianFrameMs: sorted[Math.floor(sorted.length * 0.5)],
    p95FrameMs: sorted[Math.floor(sorted.length * 0.95)],
    framesOver34ms: frames.filter((n) => n > 34).length,
    layoutEvents: durations.filter((e) => e.name === "Layout").length,
    totalLayoutMs: durations
      .filter((e) => e.name === "Layout")
      .reduce((n, e) => n + e.ms, 0),
    note: "Headless Chrome local sample, not a guarantee for all devices. Trace can be opened in Chrome Performance.",
  };
  await fs.writeFile(
    "artifacts/approval-performance.json",
    JSON.stringify(result, null, 2),
  );
  console.log(result);
} finally {
  await browser.close();
  await fixture.close();
}
