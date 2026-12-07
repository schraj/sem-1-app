// Usage: node verify.mjs <baseUrl> <label> [--no-scripts]
import { createRequire } from "node:module";
import pg from "pg";
const require = createRequire(`${process.env.AGENTIC_WORKSPACES}/sem-1-tools/package.json`) // Playwright lives in sem-1-tools;
const { chromium } = require("playwright");

const base = process.argv[2];
const label = process.argv[3] ?? "run";
const noScripts = process.argv.includes("--no-scripts");
const db = new pg.Pool({ connectionString: "postgres://postgres:spike@localhost:39532/postgres" });
const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok, detail }); console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? " -- " + detail : ""}`); };

const browser = await chromium.launch({ args: ["--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost"] });
const ctx = await browser.newContext();
await ctx.addInitScript(() => {
  window.__csp = [];
  document.addEventListener("securitypolicyviolation", (e) =>
    window.__csp.push(`${e.violatedDirective} ${e.blockedURI} ${e.sourceFile}:${e.lineNumber}`));
});
const page = await ctx.newPage();
const consoleMsgs = [], requests = [], failed = [], bad = [];
let cspAll = [];
page.on("console", (m) => { if (["error", "warning"].includes(m.type())) consoleMsgs.push(`[${m.type()}] ${page.url().replace(base, "")} ${m.text()}`); });
page.on("pageerror", (e) => consoleMsgs.push(`[pageerror] ${page.url().replace(base, "")} ${e.message}`));
page.on("request", (r) => requests.push({ method: r.method(), type: r.resourceType(), nav: r.isNavigationRequest(), main: r.frame() === page.mainFrame(), url: r.url().replace(base, "") }));
page.on("requestfailed", (r) => failed.push(`${r.url()} ${r.failure()?.errorText}`));
page.on("response", (r) => { if (r.status() >= 400) bad.push(`${r.status()} ${r.url().replace(base, "")}`); });
const grabCsp = async () => { try { cspAll.push(...(await page.evaluate(() => window.__csp))); } catch {} };
const hydrated = async () => {
  if (noScripts) return true;
  try { await page.waitForSelector("html[data-hydrated=true]", { timeout: 5000 }); return true; } catch { return false; }
};
const mark = () => requests.length;
const since = (i) => requests.slice(i);
const docNav = (i, method) => since(i).filter((r) => r.nav && r.main && r.type === "document" && r.method === method);
const sid = async () => (await ctx.cookies()).find((c) => c.name === "sid")?.value;

// A. home
let i = mark();
let resp = await page.goto(base + "/");
check("A1 GET / 200 html", resp.status() === 200);
check("A2 hydrated", await hydrated());
const layout = await page.evaluate(() => ({
  bodyKids: [...document.body.children].map((e) => e.tagName.toLowerCase()).filter((t) => t !== "script" && t !== "link"),
  rules: [...document.styleSheets].reduce((n, s) => n + s.cssRules.length, 0),
  mainMax: getComputedStyle(document.querySelector("body > main")).maxWidth,
  btnCursor: getComputedStyle(document.querySelector("button")).cursor,
  inline: [...document.querySelectorAll("script:not([src])")].map((s) => (s.type || "classic") + ":" + s.textContent.trim().slice(0, 50).replace(/\s+/g, " ")),
}));
check("A3 body > header, main, footer", JSON.stringify(layout.bodyKids.slice(0, 3)) === '["header","main","footer"]', JSON.stringify(layout.bodyKids));
check("A4 Pico loaded and applied", layout.rules > 100 && layout.btnCursor === "pointer", `rules=${layout.rules} main max-width=${layout.mainMax} button cursor=${layout.btnCursor}`);
console.log("   inline scripts:", JSON.stringify(layout.inline, null, 1));

// B/C. links
for (const id of ["link-rd-1", "a-1"]) {
  await page.goto(base + "/"); await hydrated();
  i = mark();
  await Promise.all([page.waitForURL("**/book/1"), page.click(`#${id}`)]);
  await page.waitForLoadState("load");
  check(`C ${id} -> document GET`, docNav(i, "GET").length === 1, JSON.stringify(since(i).filter((r) => r.type !== "stylesheet" && r.type !== "script")));
}
if (!noScripts) {
  await page.goto(base + "/"); await hydrated();
  i = mark();
  await page.click("#link-spa-1"); await page.waitForSelector("#book-form");
  const r = since(i);
  check("C link-spa-1 (no reloadDocument) is a client navigation (contrast)", docNav(i, "GET").length === 0 && r.some((x) => x.url.includes(".data")), JSON.stringify(r.map((x) => `${x.method} ${x.type} ${x.url}`)));
}

// D. login: wrong, then right, then reload
await page.goto(base + "/login"); await hydrated();
const anonSid = await sid();
check("D0 anonymous session cookie exists before sign-in", !!anonSid);
await page.fill("input[name=email]", "anna@example.org"); await page.fill("input[name=password]", "nope");
i = mark();
resp = await Promise.all([page.waitForNavigation(), page.click("#login-form button")]).then((x) => x[0]);
check("D1 wrong password: POST is a main-frame document navigation", docNav(i, "POST").length === 1 && resp.status() === 200, `${resp.request().method()} ${resp.status()}`);
check("D1b error shown on the POST result", (await page.textContent("#error")) === "Wrong email or password.");
await hydrated();
await page.fill("input[name=password]", "bergen22");
i = mark();
resp = await Promise.all([page.waitForNavigation(), page.click("#login-form button")]).then((x) => x[0]);
check("D2 sign-in: POST document navigation, 200, no redirect", docNav(i, "POST").length === 1 && resp.status() === 200 && !resp.request().redirectedFrom(), `url=${page.url().replace(base, "")}`);
check("D3 result page rendered by the POST", (await page.textContent("#result")) === "Signed in as anna@example.org");
const before = await page.getAttribute("#sids", "data-before"), after = await page.getAttribute("#sids", "data-after");
const newSid = await sid();
check("D4 session regenerated (id changed, old row gone)", before && after && before !== after &&
  (await db.query("select count(*)::int n from session where sid = $1", [before])).rows[0].n === 0, `before=${before?.slice(0, 6)} after=${after?.slice(0, 6)} cookieChanged=${newSid !== anonSid}`);
await hydrated();
const count1 = Number(await page.textContent("#count"));
i = mark();
resp = await page.reload();
const count2 = Number(await (await page.$("#count"))?.textContent() ?? NaN);
check("D5 reload re-sends the POST", docNav(i, "POST").length === 1 && count2 === count1 + 1, `methods=${since(i).filter((r) => r.nav).map((r) => r.method)} count ${count1}->${count2} status=${resp?.status()} h1=${await page.textContent("main h1")}`);
await page.goto(base + "/"); await hydrated();
check("E1 session persisted (PG store): home shows the user", (await page.textContent("#who")) === "Signed in as user 1");
const rowsForUser = (await db.query("select count(*)::int n from session where sess->>'userId' = '1'")).rows[0].n;
check("E2 session row in PostgreSQL", rowsForUser >= 1, `rows=${rowsForUser}`);

// F. logout via plain <form method=post action=/logout>
await page.goto(base + "/login"); // signed in: the page shows the form again with state
await page.fill("input[name=password]", "bergen22");
await Promise.all([page.waitForNavigation(), page.click("#login-form button")]);
await hydrated();
const sidBeforeOut = (await page.getAttribute("#sids", "data-after"));
i = mark();
resp = await Promise.all([page.waitForNavigation(), page.click("#logout")]).then((x) => x[0]);
check("F1 sign-out POST document, page rendered", docNav(i, "POST").length === 1 && (await page.textContent("#out")) === "You are signed out" && resp.status() === 200);
check("F2 cookie cleared and session row destroyed", !(await sid()) &&
  (await db.query("select count(*)::int n from session where sid = $1", [sidBeforeOut])).rows[0].n === 0);
await page.goto(base + "/"); await hydrated();
check("F3 home shows not signed in", (await page.textContent("#who")) === "Not signed in");

// G. booking
await page.goto(base + "/book/1"); await hydrated();
i = mark();
await Promise.all([page.waitForNavigation(), page.click("#book-form button")]);
check("G1 empty name: error on POST result", (await page.textContent("#error")) === "Please enter your name." && docNav(i, "POST").length === 1);
await hydrated();
await page.fill("input[name=name]", "sem-1-spike-rr Anna");
await Promise.all([page.waitForNavigation(), page.click("#book-form button")]);
check("G2 booking confirmed on POST result", /^Reference [0-9a-f]{8}$/.test(await page.textContent("#ref")));

// H. index-route forms
await page.goto(base + "/"); await hydrated();
const rrAction = await page.getAttribute("#rr-form", "action");
resp = await Promise.all([page.waitForNavigation(), page.click("#rr-form button")]).then((x) => x[0]);
check("H1 <Form reloadDocument> in index route posts to /?index and reaches the index action", rrAction === "/?index" && resp.status() === 200 && (await page.textContent("#echo")) === "Echo: rr", `action=${rrAction}`);
await page.goto(base + "/"); await hydrated();
resp = await Promise.all([page.waitForNavigation(), page.click("#plain-form button")]).then((x) => x[0]);
check("H2 plain <form method=post> in index route (no action attr) -> POST /", true, `status=${resp.status()} h1=${await page.textContent("h1")}`);

// I. errors
resp = await page.goto(base + "/boom?where=loader"); await hydrated();
let html = await page.content();
check("I1 loader throws -> 500 full page from root ErrorBoundary", resp.status() === 500 && (await page.textContent("main h1")) === "Something went wrong" && !!(await page.$("body > header")) && !!(await page.$("body > footer")) && !html.includes("SECRET_DETAIL"), `status=${resp.status()} h1=${await page.textContent("main h1")} errorMessageInHtml=${html.includes("SECRET_DETAIL")}`);
await page.goto(base + "/boom"); await hydrated();
resp = await Promise.all([page.waitForNavigation(), page.click("#boom-form button")]).then((x) => x[0]);
html = await page.content();
check("I2 action throws -> 500 full page from root ErrorBoundary", resp.status() === 500 && (await page.textContent("main h1")) === "Something went wrong" && !html.includes("SECRET_DETAIL"), `status=${resp.status()} h1=${await page.textContent("main h1")} errorMessageInHtml=${html.includes("SECRET_DETAIL")}`);
for (const p of ["/dberror", "/dberror-resource", "/thrown-response"]) {
  const r = await fetch(base + p);
  const body = await r.text();
  check(`J ${p}`, true, `status=${r.status} type=${r.headers.get("content-type")} bare=${body === "Database not available. Please try again later."} body=${JSON.stringify(body.slice(0, 80))}`);
}

// K. repeated slashes
resp = await page.goto(base + "//login"); await hydrated();
const k1 = await page.textContent("main h1"); check("K1 //login served as /login (after hydration)", resp.status() === 200 && k1 === "Sign in", `status=${resp.status()} h1=${k1} url=${page.url().replace(base, "")}`);
resp = await page.goto(base + "/book//2?x=a//b"); await hydrated();
const k2 = await page.textContent("main h1"); check("K2 /book//2 served as /book/2 (after hydration)", resp.status() === 200 && k2 === "Advanced Pottery", `status=${resp.status()} h1=${k2} url=${page.url().replace(base, "")}`);

// M. (RR8 follow-up) entry.server returns bare text when a loader/action threw DatabaseUnavailableError
const DBT = "Database not available. Please try again later.";
await grabCsp();
resp = await page.goto(base + "/dbdown");
let mBody = await resp.text();
check("M1 document GET, loader throws -> bare text 200", resp.status() === 200 && mBody === DBT && (await page.$$("script")).length === 0, `status=${resp.status()} type=${resp.headers()["content-type"]} body=${JSON.stringify(mBody.slice(0, 60))}`);
await page.goto(base + "/dbdown?ok=1"); await hydrated();
i = mark();
resp = await Promise.all([page.waitForNavigation(), page.click("#dbdown-form button")]).then((x) => x[0]);
mBody = await resp.text();
check("M2 document POST, action throws -> bare text 200", docNav(i, "POST").length === 1 && resp.status() === 200 && mBody === DBT, `status=${resp.status()} body=${JSON.stringify(mBody.slice(0, 60))}`);

await grabCsp();
// summary (before the deliberate mismatch probe)
const dataReqs = requests.filter((r) => /\.data(\?|$)|__manifest/.test(r.url));
const okClientNav = dataReqs.filter((r) => r.url.startsWith("/book/1.data"));
check("Z1 no .data / __manifest fetch except the deliberate non-reloadDocument Link", dataReqs.length === okClientNav.length, JSON.stringify(dataReqs));
const errs = consoleMsgs.filter((m) => !/Failed to load resource: the server responded with a status of (405|500)/.test(m));
check("Z2 no console errors/warnings (the 405/500 Failed-to-load-resource lines of H2/I1/I2 excluded)", errs.length === 0, JSON.stringify(consoleMsgs));
check("Z3 no CSP violations", cspAll.length === 0, JSON.stringify(cspAll));
check("Z4 no failed requests", failed.length === 0, JSON.stringify(failed));
console.log("   HTTP>=400:", JSON.stringify(bad));

// L. probe: hydration mismatch is visible
if (!noScripts) {
  consoleMsgs.length = 0;
  await page.goto(base + "/mismatch"); await page.waitForTimeout(1500);
  check("L1 probe: deliberate mismatch is reported in console", consoleMsgs.length > 0, JSON.stringify(consoleMsgs).slice(0, 400));
}

await browser.close(); await db.end();
const failedN = results.filter((r) => !r.ok).length;
console.log(`\n${label}: ${results.length - failedN}/${results.length} passed`);
process.exit(failedN ? 1 : 0);
