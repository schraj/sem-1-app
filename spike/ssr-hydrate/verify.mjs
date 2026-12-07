// Usage: node verify.mjs <baseUrl>
import { createRequire } from "node:module";
const require = createRequire("/Volumes/Jeremy SSD/arm-workspaces/sem-1-tools/package.json");
const { chromium } = require("playwright");

const base = process.argv[2] ?? "http://localhost:39142";
const results = {};
const browser = await chromium.launch({
  args: ["--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost"],
});

async function instrument(page, log) {
  page.on("console", (m) => log.push(`console.${m.type()}: ${m.text()}`));
  page.on("pageerror", (e) => log.push(`pageerror: ${e.message}`));
  page.on("requestfailed", (r) => log.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`));
  page.on("response", (r) => { if (r.status() >= 400) log.push(`http ${r.status()}: ${r.url()}`); });
  // Record CSP violations from the very start of every document.
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (e) => {
      console.log(`CSP-VIOLATION ${e.violatedDirective} ${e.blockedURI}`);
    });
  });
}

// --- JS enabled ---
{
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const log = [];
  await instrument(page, log);
  const nav = [];
  page.on("request", (r) => { if (r.isNavigationRequest()) nav.push(`${r.method()} ${r.resourceType()} ${r.url()}`); });
  await page.goto(base + "/");
  await page.waitForFunction(() => document.documentElement.dataset.hydrated === "true", null, { timeout: 5000 });
  results.js_get = {
    hydrated: true,
    title: await page.title(),
    bodyChildren: await page.evaluate(() => [...document.body.children].map((e) => e.tagName.toLowerCase() + (e.id ? "#" + e.id : ""))),
    headChildren: await page.evaluate(() => [...document.head.children].map((e) => e.outerHTML.slice(0, 80))),
    message: await page.textContent("#message"),
    picoApplied: await page.evaluate(() => getComputedStyle(document.querySelector("button")).cursor),
    stylesheets: await page.evaluate(() => [...document.styleSheets].map((s) => s.href)),
    rulesLoaded: await page.evaluate(() => document.styleSheets[0]?.cssRules.length ?? 0),
  };
  await page.fill("input[name=name]", "Anna </script>");
  const [resp] = await Promise.all([
    page.waitForResponse((r) => r.request().method() === "POST" && r.request().isNavigationRequest()),
    page.click("button[type=submit]"),
  ]);
  await page.waitForLoadState("load");
  await page.waitForFunction(() => document.documentElement.dataset.hydrated === "true", null, { timeout: 5000 });
  results.js_post = {
    responseResourceType: resp.request().resourceType(),
    responseStatus: resp.status(),
    contentType: resp.headers()["content-type"],
    title: await page.title(),
    submitted: await page.textContent("#submitted"),
    rehydrated: true,
    navigations: nav,
  };
  results.js_log = log;
  await ctx.close();
}

// --- JS disabled ---
{
  const ctx = await browser.newContext({ javaScriptEnabled: false });
  const page = await ctx.newPage();
  const log = [];
  await instrument(page, log);
  await page.goto(base + "/");
  await page.fill("input[name=name]", "NoJS");
  const [resp] = await Promise.all([
    page.waitForResponse((r) => r.request().method() === "POST"),
    page.click("button[type=submit]"),
  ]);
  await page.waitForLoadState("load");
  results.nojs = {
    responseResourceType: resp.request().resourceType(),
    isNavigation: resp.request().isNavigationRequest(),
    status: resp.status(),
    submitted: await page.textContent("#submitted"),
    title: await page.title(),
    hydratedAttr: await page.evaluate(() => document.documentElement.dataset.hydrated ?? null).catch(() => "n/a (js off)"),
  };
  results.nojs_log = log;
  await ctx.close();
}
await browser.close();
console.log(JSON.stringify(results, null, 2));
const bad = [...results.js_log, ...results.nojs_log].filter((l) => /error|warn|CSP-VIOLATION|requestfailed|http [45]/i.test(l));
console.log(bad.length ? "PROBLEMS:\n" + bad.join("\n") : "NO console errors/warnings, CSP violations or failed requests");
process.exit(bad.length ? 1 : 0);
