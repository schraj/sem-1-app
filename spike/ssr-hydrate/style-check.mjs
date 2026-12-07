import { createRequire } from "node:module";
const require = createRequire("/Volumes/Jeremy SSD/arm-workspaces/sem-1-tools/package.json");
const { chromium } = require("playwright");
const browser = await chromium.launch({ args: ["--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost"] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
await page.goto(process.argv[2]);
await page.waitForFunction(() => document.documentElement.dataset.hydrated === "true");
console.log(await page.evaluate(() => Object.fromEntries(["header", "main", "footer"].map((t) => {
  const cs = getComputedStyle(document.querySelector(`body > ${t}`));
  return [t, { maxWidth: cs.maxWidth, padding: cs.padding }];
}))));
await page.screenshot({ path: "screenshot.png", fullPage: true });
await browser.close();
