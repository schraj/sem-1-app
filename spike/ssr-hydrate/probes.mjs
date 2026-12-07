// Usage: node probes.mjs <baseUrl>  - shows the checks in verify.mjs can fail.
import { createRequire } from "node:module";
const require = createRequire("/Volumes/Jeremy SSD/arm-workspaces/sem-1-tools/package.json");
const { chromium } = require("playwright");
const base = process.argv[2];
const browser = await chromium.launch({ args: ["--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost"] });
for (const probe of ["mismatch", "inline-style", "inline-script"]) {
  const page = await browser.newPage();
  const log = [];
  page.on("console", (m) => log.push(`${m.type()}: ${m.text().slice(0, 160)}`));
  await page.addInitScript(() => document.addEventListener("securitypolicyviolation",
    (e) => console.log(`CSP-VIOLATION ${e.violatedDirective} ${e.blockedURI}`)));
  await page.goto(`${base}/?probe=${probe}`);
  await page.waitForTimeout(800);
  const extra = await page.evaluate(() => ({ probeText: document.getElementById("probe")?.textContent ?? null, inlineRan: window.inlineRan ?? false, hydrated: document.documentElement.dataset.hydrated ?? null }));
  console.log(`--- ${probe} ${JSON.stringify(extra)}\n` + log.join("\n"));
  await page.close();
}
await browser.close();
