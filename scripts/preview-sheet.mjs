import { chromium } from "@playwright/test";
import fs from "node:fs/promises";
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ||
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
const page = await browser.newPage({
  viewport: { width: 1440, height: 960 },
  deviceScaleFactor: 1,
});
const light = (
  await fs.readFile("artifacts/dashboard-1440-light.png")
).toString("base64");
const dark = (await fs.readFile("artifacts/dashboard-1440-dark.png")).toString(
  "base64",
);
await page.setContent(
  `<html><head><style>*{box-sizing:border-box}body{margin:0;background:#dce4eb;padding:20px;display:grid;grid-template-columns:1fr 1fr;gap:20px;font:500 13px system-ui;color:#183047}p{margin:0 0 12px}img{width:100%;border-radius:8px;display:block;box-shadow:0 2px 15px #1525380c}small{float:right;font-weight:400;color:#506374}</style></head><body><section><p>Research desk · Light <small>Fictional demo data</small></p><img src="data:image/png;base64,${light}"/></section><section><p>Research desk · Dark <small>TEMP visual identity</small></p><img src="data:image/png;base64,${dark}"/></section></body></html>`,
);
await page.screenshot({
  path: "artifacts/screenshots-overview.png",
  fullPage: true,
});
await browser.close();
