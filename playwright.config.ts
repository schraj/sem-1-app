import { defineConfig } from "@playwright/test";
import { readFileSync } from "node:fs";

// One project per target in e2e/targets.json; every spec runs against each of them.
const cfg = JSON.parse(readFileSync("e2e/targets.json", "utf8")) as {
  targets: Record<string, { baseURL: string; baseURLEnv?: string; mailURL: string; mailURLEnv?: string; driver: string }>;
};

// E2E_PENDING=1 also runs e2e/pending/ (specs proven on legacy whose feature is not built yet).
const pending = !!process.env.E2E_PENDING;

export default defineConfig({
  // One test directory in both modes, so a test's file reads the same in every report ("specs/…" or "pending/…") and
  // legacy's results (run with E2E_PENDING) pair with the new application's.
  testDir: "e2e",
  testMatch: pending ? ["specs/**/*.spec.ts", "pending/**/*.spec.ts"] : ["specs/**/*.spec.ts"],
  workers: 1, // one worker per job: legacy has one writer at a time; the new suite is split across CI shards instead
  retries: 0, // no retries on either target: a test that fails and then passes is flaky, not passed
  timeout: 60_000,
  use: {
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    // Every host but the machine itself is unresolvable: no page reaches another site (the fixture also fails the test).
    launchOptions: { args: ["--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost"] },
  },
  projects: Object.entries(cfg.targets).map(([name, t]) => ({
    name,
    use: { baseURL: (t.baseURLEnv && process.env[t.baseURLEnv]) || t.baseURL },
    // A test only one application can run carries @legacy-only or @new-only in its title and is listed in
    // e2e/parity-exceptions.yaml with its reason; the other application does not run it.
    grepInvert: name === "legacy" ? /@new-only/ : /@legacy-only/,
    metadata: {
      driver: t.driver,
      mailURL: (t.mailURLEnv && process.env[t.mailURLEnv]) || t.mailURL,
    },
  })),
});
