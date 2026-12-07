import { test as base, expect } from "@playwright/test";
import type { Driver } from "./drivers/driver";
import { drivers } from "./drivers";

type Meta = { driver: string; mailURL: string };

export const test = base.extend<{ driver: Driver; onlyOwnHosts: void }>({
  // Fails the test if any page of the test's browser context (popups and new tabs included) asks any host other than
  // the application's and its mail catcher's (auto, every test). The launch's resolver rule already blocks them.
  onlyOwnHosts: [
    async ({ context, baseURL }, use, testInfo) => {
      const meta = testInfo.project.metadata as Meta;
      const allowed = new Set([new URL(baseURL!).host, new URL(meta.mailURL).host]);
      const foreign: string[] = [];
      context.on("request", (r) => {
        const u = new URL(r.url());
        if ((u.protocol === "http:" || u.protocol === "https:") && !allowed.has(u.host)) foreign.push(u.host);
      });
      await use();
      expect(foreign, "requests to hosts other than the application").toEqual([]);
    },
    { auto: true },
  ],
  driver: async ({ page }, use, testInfo) => {
    const meta = testInfo.project.metadata as Meta;
    const Impl = drivers[meta.driver];
    if (!Impl) throw new Error(`no driver "${meta.driver}" in e2e/drivers/index.ts`);
    const driver = new Impl(page, meta.mailURL);
    await use(driver);
    // A31 on every test, on both applications: no script error, uncaught exception or CSP refusal on any page the
    // test opened, and no page's script asked a server for anything (pages are documents, never driven by scripts).
    expect(await driver.readPageProblems(), "problems in the browser on the pages this test opened").toEqual([]);
  },
});
export { expect };

let n = 0;
/**
 * A name no other test, shard or run uses, for data a test creates. It starts with the run's prefix (`sem-1-`) and
 * carries a random part: the time and a counter alone repeat across shards started in the same millisecond.
 */
export const uniq = (prefix: string) =>
  `sem-1-${prefix}-${Date.now().toString(36)}${(n++).toString(36)}${Math.random().toString(36).slice(2, 7)}`;

/** The seeded accounts each spec file may use (e2e/accounts.ts). Specs import everything from this file. */
export { accountsFor } from "./accounts";
/** The seeded seminars, dates as the pages write them, and the helpers specs share (e2e/support.ts). */
export * from "./support";
