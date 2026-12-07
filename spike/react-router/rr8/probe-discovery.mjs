// Which non-document requests does a hydrated page make on its own? (route discovery)
import { createRequire } from "node:module";
const require = createRequire(`${process.env.AGENTIC_WORKSPACES}/sem-1-tools/package.json`) // Playwright lives in sem-1-tools;
const { chromium } = require("playwright");
const browser = await chromium.launch({ args: ["--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost"] });
for (const base of process.argv.slice(2)) {
  const page = await browser.newPage();
  const reqs = [];
  page.on("request", (r) => { if (!["document", "script", "stylesheet"].includes(r.resourceType())) reqs.push(`${r.method()} ${r.resourceType()} ${r.url().replace(base, "")}`); });
  await page.goto(base + "/"); await page.waitForSelector("html[data-hydrated=true]"); await page.waitForTimeout(1500);
  await page.hover("#link-rd-1"); await page.waitForTimeout(500);
  console.log(base, JSON.stringify(reqs));
  await page.close();
}
await browser.close();
