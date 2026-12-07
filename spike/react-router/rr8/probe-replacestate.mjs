// Shows the mechanism behind D5: any history.replaceState on a POST-result entry turns reload into a GET.
import { createRequire } from "node:module";
const require = createRequire(`${process.env.AGENTIC_WORKSPACES}/sem-1-tools/package.json`) // Playwright lives in sem-1-tools;
const { chromium } = require("playwright");
const [noScriptsBase, hydratedBase] = process.argv.slice(2);
const browser = await chromium.launch({ args: ["--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost"] });
async function post(base) {
  const page = await browser.newPage();
  await page.goto(base + "/login");
  await page.fill("input[name=password]", "x");
  await Promise.all([page.waitForNavigation(), page.click("#login-form button")]);
  return page;
}
const methodOfReload = async (page) => { let m; page.once("request", (r) => { if (r.isNavigationRequest()) m = r.method(); }); await page.reload(); return m; };
let p = await post(noScriptsBase);
console.log("no client JS, history.state =", JSON.stringify(await p.evaluate(() => history.state)), "reload ->", await methodOfReload(p));
p = await post(noScriptsBase);
await p.evaluate(() => history.replaceState(history.state, ""));
console.log("no client JS + one replaceState(same state) -> reload ->", await methodOfReload(p));
p = await post(hydratedBase);
await p.waitForSelector("html[data-hydrated=true]");
console.log("hydrated RR, history.state =", JSON.stringify(await p.evaluate(() => history.state)), "reload ->", await methodOfReload(p));
await browser.close();
