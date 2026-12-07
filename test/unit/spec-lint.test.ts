// The spec lint (e2e/lint/spec-lint.mjs) refuses each way of breaking a rule, on that rule alone, and passes a suite
// that keeps every rule, including the cases the rules allow. Each fixture is the clean suite below with one file
// added or replaced, written to a temporary folder (so Playwright never sees it as a spec).
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
// @ts-expect-error a plain ES module without types
import { lint } from "../../e2e/lint/spec-lint.mjs";

type Finding = { rule: string; file: string; message: string };
type Files = Record<string, string>;

const SPEC = "e2e/specs/F-01.01-sign-in.spec.ts";
const DRIVER = "e2e/drivers/d.ts";

const spec = (body: string, title = "[S-01.01.10] The sign-in form") => `import { test, expect } from "../fixtures";
test.describe("${title}", () => {
${body}
});
`;
const readsTheForm = `  test("reads the form", async ({ driver }) => {
    expect(await driver.readSignInForm()).toBeTruthy();
  });`;
const driver = (body: string, imports = `import type { Page } from "@playwright/test";`) => `${imports}
export class D {
  constructor(private page: Page) {}
  async startSignIn() { await this.page.goto("/"); }
${body}
}
`;

/** A suite that keeps every rule, and uses what the rules allow. */
const CLEAN: Files = {
  "playwright.config.ts": `export default { testDir: "e2e", retries: 0, workers: 1 };\n`,
  "e2e/fixtures.ts": `import { test as base, expect } from "@playwright/test";
export const test = base.extend<{ onlyOwnHosts: void }>({
  onlyOwnHosts: [async ({ context }, use) => { const seen: string[] = []; context.on("request", (r) => seen.push(r.url())); await use(); expect(seen).toBeDefined(); }, { auto: true }],
});
export { expect };
`,
  "e2e/accounts.ts": `export const accounts = { anna: { email: "anna@example.org" } };\n`,
  "e2e/drivers/settle.ts": `import type { Page } from "@playwright/test";
export async function settle(page: Page) { await page.waitForTimeout(25); await new Promise((r) => setTimeout(r, 0)); }
`,
  [DRIVER]: driver(`  async givenAccount(name: string) { await this.page.request.post("/__test/accounts", { data: { name } }); }
  async givenSeminar(base: string) { await this.page.request.post(\`\${base}/__test/seminars\`, { data: {} }); }`),
  [SPEC]: spec(`${readsTheForm}
  test.beforeEach(async ({ driver }) => { await driver.startSignIn(); });`),
  "e2e/pending/F-01.01-sign-in.spec.ts": spec(`  test("refuses a wrong password", async ({ driver }) => {
    test.describe.configure({ mode: "serial" });
    expect(await driver.readSignInForm()).toBeTruthy();
  });`, "[S-01.01.02] One message for every failed sign-in"),
  "e2e/pending/F-02.01-seminar-list.spec.ts": spec(`  test("lists them", async ({ driver }) => {
    await test.step("open", async () => { await driver.openSite(); });
  });`, "[S-02.01.01] See which seminars are coming up"),
};

/** Each case: the file(s) that break one rule, and that rule. */
const CASES: Record<string, { rule: string; files: Files }> = {
  "fails retries in the configuration, on R1-no-retries only": { rule: "R1-no-retries", files: { "playwright.config.ts": `export default { retries: 2 };\n` } },
  "fails retries set in a describe, on R1-no-retries only": { rule: "R1-no-retries", files: { [SPEC]: spec(`  test.describe.configure({ retries: 1 });\n${readsTheForm}`) } },
  "fails a quoted retries key, on R1-no-retries only": { rule: "R1-no-retries", files: { "playwright.config.ts": `export default { "retries": 1 };\n` } },
  "fails a shorthand retries, on R1-no-retries only": { rule: "R1-no-retries", files: { "playwright.config.ts": `const retries = 1;\nexport default { retries };\n` } },
  "fails expect().toPass(), on R1-no-retries only": { rule: "R1-no-retries", files: { [SPEC]: spec(`  test("polls", async ({ driver }) => {\n    await expect(async () => { await driver.startSignIn(); }).toPass();\n  });`) } },
  "fails code reading the retry count, on R1-no-retries only": { rule: "R1-no-retries", files: { "e2e/fixtures.ts": `import { test as base } from "@playwright/test";\nexport const test = base.extend({ x: async ({}, use, info) => { await use(info.retry); } });\n` } },

  "fails a spec importing Playwright, on R2-driver-only only": { rule: "R2-driver-only", files: { [SPEC]: spec(readsTheForm).replace(`from "../fixtures"`, `from "@playwright/test"`) } },
  "fails a spec taking the page fixture, on R2-driver-only only": { rule: "R2-driver-only", files: { [SPEC]: spec(`  test("goes", async ({ page }) => { await page.goto("/"); });`) } },
  "fails a spec taking its fixtures undestructured, on R2-driver-only only": { rule: "R2-driver-only", files: { [SPEC]: spec(`  test("goes", async (fx) => { await fx.driver.startSignIn(); });`) } },
  "fails a spec reaching through the driver, on R2-driver-only only": { rule: "R2-driver-only", files: { [SPEC]: spec(`  test("goes", async ({ driver }) => { await (driver as any).page.goto("/"); });`) } },

  "fails page.route in a driver, on R3-no-interception only": { rule: "R3-no-interception", files: { [DRIVER]: driver(`  async fake() { await this.page.route("**/login.php", (r) => r.fulfill({ body: "x" })); }`) } },
  'fails page["route"] in a driver, on R3-no-interception only': { rule: "R3-no-interception", files: { [DRIVER]: driver(`  async fake() { await this.page["route"]("**", (r) => r.abort()); }`) } },
  "fails interception in the fixtures, on R3-no-interception only": { rule: "R3-no-interception", files: { "e2e/fixtures.ts": `import { test as base } from "@playwright/test";\nexport const test = base.extend({ page: async ({ page }, use) => { await page.route("**", (r) => r.continue()); await use(page); } });\n` } },
  "fails interception in another helper, on R3-no-interception only": { rule: "R3-no-interception", files: { "e2e/helpers.ts": `import type { BrowserContext } from "@playwright/test";\nexport const offline = (c: BrowserContext) => c.setOffline(true);\n` } },

  "fails a test-only route outside a setup action, on R3-test-route-setup-only only": { rule: "R3-test-route-setup-only", files: { [DRIVER]: driver(`  async readAccounts() { await this.page.goto("/__test/accounts"); }`) } },
  "fails a test-only route in a template outside a setup action, on R3-test-route-setup-only only": { rule: "R3-test-route-setup-only", files: { [DRIVER]: driver(`  async readAccounts(base: string) { await this.page.goto(\`\${base}/__test/accounts\`); }`) } },
  "fails a test-only route in a helper, on R3-test-route-setup-only only": { rule: "R3-test-route-setup-only", files: { "e2e/helpers.ts": `export const givenX = async (post: (u: string) => Promise<void>) => { await post("/__test/x"); };\n` } },
  "fails a setup action reading the answer's body, on R3-test-route-setup-only only": { rule: "R3-test-route-setup-only", files: { [DRIVER]: driver(`  async givenAccount() { const r = await this.page.request.post("/__test/accounts"); await r.json(); }`) } },
  "fails a setup action reading the answer's status, on R3-test-route-setup-only only": { rule: "R3-test-route-setup-only", files: { [DRIVER]: driver(`  async givenAccount() { const r = await this.page.request.post("/__test/accounts"); if (r.status() > 299) throw new Error("setup: refused"); }`) } },
  "fails a setup action returning the answer, on R3-test-route-setup-only only": { rule: "R3-test-route-setup-only", files: { [DRIVER]: driver(`  async givenAccount() { return this.page.request.post("/__test/accounts"); }`) } },

  "fails expect in a driver, on R3-no-assert only": { rule: "R3-no-assert", files: { [DRIVER]: driver(`  async check() { expect(1).toBe(1); }`, `import { expect, type Page } from "@playwright/test";`) } },
  "fails expect imported under another name, on R3-no-assert only": { rule: "R3-no-assert", files: { [DRIVER]: driver(`  async check() { check(1).toBe(1); }`, `import { expect as check, type Page } from "@playwright/test";`) } },
  "fails expect through a namespace import, on R3-no-assert only": { rule: "R3-no-assert", files: { [DRIVER]: driver(`  async check() { pw.expect(1).toBe(1); }`, `import * as pw from "@playwright/test";\nimport type { Page } from "@playwright/test";`) } },

  "fails waitForTimeout in a driver, on R3-no-fixed-wait only": { rule: "R3-no-fixed-wait", files: { [DRIVER]: driver(`  async pause() { await this.page.waitForTimeout(500); }`) } },
  "fails a setTimeout sleep in a driver, on R3-no-fixed-wait only": { rule: "R3-no-fixed-wait", files: { [DRIVER]: driver(`  async pause() { await new Promise((r) => setTimeout(r, 500)); }`) } },
  "fails a second file named settle.ts, on R3-no-fixed-wait only": { rule: "R3-no-fixed-wait", files: { "e2e/drivers/sub/settle.ts": `import type { Page } from "@playwright/test";\nexport const pause = (p: Page) => p.waitForTimeout(500);\n` } },

  "fails a spec reading the project, on R4-no-target-branch only": { rule: "R4-no-target-branch", files: { [SPEC]: spec(`  test("branches", async ({ driver }) => {\n    if (test.info().project.name === "legacy") await driver.startSignIn();\n  });`) } },
  'fails a spec reading info["project"], on R4-no-target-branch only': { rule: "R4-no-target-branch", files: { [SPEC]: spec(`  test("branches", async ({ driver }, info) => {\n    if (info["project"].name === "legacy") await driver.startSignIn();\n  });`) } },
  "fails a spec taking the baseURL fixture, on R4-no-target-branch only": { rule: "R4-no-target-branch", files: { [SPEC]: spec(`  test("branches", async ({ driver, baseURL }) => {\n    if (baseURL?.includes("8480")) await driver.startSignIn();\n  });`) } },

  "fails a setup action passing the answer on, on R3-test-route-setup-only only": { rule: "R3-test-route-setup-only", files: { [DRIVER]: driver(`  out: unknown[] = [];\n  async givenAccount() { this.out.push(await this.page.request.post("/__test/accounts")); }`) } },
  "fails a spec destructuring the environment, on R4-no-target-branch only": { rule: "R4-no-target-branch", files: { [SPEC]: spec(`  test("branches", async ({ driver }) => {\n    const { env } = process;\n    if (env.LEGACY) await driver.startSignIn();\n  });`) } },
  "fails test.use in a spec, on R4-no-target-branch only": { rule: "R4-no-target-branch", files: { [SPEC]: spec(`  test.use({ baseURL: "http://localhost:3000" });\n${readsTheForm}`) } },
  "fails a spec reading the environment, on R4-no-target-branch only": { rule: "R4-no-target-branch", files: { [SPEC]: spec(`  test("branches", async ({ driver }) => {\n    if (process.env.LEGACY) await driver.startSignIn();\n  });`) } },
  "fails a spec inspecting its driver, on R4-no-target-branch only": { rule: "R4-no-target-branch", files: { [SPEC]: spec(`  test("branches", async ({ driver }) => {\n    if (driver.constructor.name === "LegacyDriver") await driver.startSignIn();\n  });`) } },
  "fails launchOptions set in the fixtures, on R4-no-target-branch only": { rule: "R4-no-target-branch", files: { "e2e/fixtures.ts": `import { test as base } from "@playwright/test";\nexport const test = base.extend({});\ntest.use({ launchOptions: { args: [] } });\n` } },
  "fails a setup action keeping the answer in a field, on R3-test-route-setup-only only": { rule: "R3-test-route-setup-only", files: { [DRIVER]: driver(`  last: unknown;\n  async givenAccount() { this.last = await this.page.request.post("/__test/accounts"); }`) } },
  "fails a setup action keeping the answer in a variable, on R3-test-route-setup-only only": { rule: "R3-test-route-setup-only", files: { [DRIVER]: driver(`  async givenAccount() { const r = await this.page.request.post("/__test/accounts"); void r; }`) } },
  "fails a file not named for its feature, on R5-naming only": { rule: "R5-naming", files: { "e2e/specs/sign-in.spec.ts": spec(readsTheForm) } },
  "fails a describe not titled with its story, on R5-naming only": { rule: "R5-naming", files: { [SPEC]: spec(readsTheForm, "The sign-in form") } },
  "fails a story in another feature's file, on R5-naming only": { rule: "R5-naming", files: { [SPEC]: spec(readsTheForm, "[S-02.01.01] See which seminars are coming up") } },
  "fails a describe title held in a variable, on R5-naming only": { rule: "R5-naming", files: { [SPEC]: spec(readsTheForm).replace(`test.describe("[S-01.01.10] The sign-in form"`, `const t = "[S-01.01.10] The sign-in form";\ntest.describe(t`) } },
  "fails a test outside any describe, on R5-naming only": { rule: "R5-naming", files: { [SPEC]: `import { test, expect } from "../fixtures";\ntest("reads the form", async ({ driver }) => {\n  expect(await driver.readSignInForm()).toBeTruthy();\n});\n` } },
  "fails two spec files for one feature, on R5-naming only": { rule: "R5-naming", files: { "e2e/specs/F-01.01-sign-in-more.spec.ts": spec(readsTheForm) } },
  "fails a pending file named apart from its feature's file in specs, on R5-naming only": { rule: "R5-naming", files: { "e2e/pending/F-01.01-sign-in.spec.ts": "", "e2e/pending/F-01.01-signing-in.spec.ts": spec(readsTheForm) } },

  "fails .only, on R6-no-focus only": { rule: "R6-no-focus", files: { [SPEC]: spec(readsTheForm.replace(`test("reads`, `test.only("reads`)) } },
  "fails test.skip, on R6-no-focus only": { rule: "R6-no-focus", files: { [SPEC]: spec(readsTheForm.replace(`test("reads`, `test.skip("reads`)) } },
  'fails test["skip"], on R6-no-focus only': { rule: "R6-no-focus", files: { [SPEC]: spec(readsTheForm.replace(`test("reads`, `test["skip"]("reads`)) } },
  "fails an alias of test, on R6-no-focus only": { rule: "R6-no-focus", files: { [SPEC]: spec(`  const t = test;\n  t("reads the form", async ({ driver }) => { expect(await driver.readSignInForm()).toBeTruthy(); });`) } },
};

function suite(files: Files): string {
  const root = mkdtempSync(path.join(tmpdir(), "spec-lint-"));
  for (const [rel, content] of Object.entries({ ...CLEAN, ...files })) {
    if (content === "") continue; // "" removes a clean file
    mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    writeFileSync(path.join(root, rel), content);
  }
  return root;
}

describe("spec lint", () => {
  it("passes a suite that keeps every rule, including the allowed cases", () => {
    expect(lint(suite({}))).toEqual([]);
  });

  for (const [title, { rule, files }] of Object.entries(CASES)) {
    it(title, () => {
      const found = lint(suite(files)) as Finding[];
      expect(found.length, JSON.stringify(found)).toBeGreaterThan(0);
      expect([...new Set(found.map((f) => f.rule))], JSON.stringify(found)).toEqual([rule]);
    });
  }

  it("passes the suite in this repository", () => {
    expect(lint(path.resolve("."))).toEqual([]);
  });
});
