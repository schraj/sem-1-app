# Spec lint

`node e2e/lint/spec-lint.mjs` checks the parts of the parity suite's rules (CLAUDE.md stage 7, `e2e/` layout) that a
machine can check. `npm run lint` runs it, and so does the `lint` job in CI. `test/unit/spec-lint.test.ts` holds one
fixture per way of breaking a rule (each the clean suite with one file changed, written to a temporary folder) and
checks that each fails on that rule alone; a clean fixture that uses every allowed case passes, and so does the suite
in this repository.

Where the rules apply: specs (`e2e/specs/`, `e2e/pending/`); drivers (`e2e/drivers/`); helpers (every other `.ts`
file under `e2e/`, such as `fixtures.ts`); and `playwright.config.ts`.

## Rules it checks

| Rule | Where | What it refuses | Why |
|---|---|---|---|
| R1-no-retries | everywhere | `retries` other than the literal 0 (also quoted or shorthand); code reading the retry count; `expect(…).toPass()` | No retries on either target: a test that fails and then passes is flaky, not passed |
| R2-driver-only | specs | imports from anywhere but `../fixtures`; any fixture but `driver`, or fixtures not destructured; `.page`, `.context`, `.browser`, `.request` on anything; `as any` | Specs talk only to a driver |
| R3-no-interception | drivers, helpers | `route`, `routeFromHAR`, `routeWebSocket`, `unroute`, `unrouteAll`, `setExtraHTTPHeaders`, `setOffline` (also as `x["route"]`) | The suite never intercepts a request or answers one on an application's behalf |
| R3-test-route-setup-only | drivers, helpers | a `/__test/` address (in any part of a string or template) outside a driver's setup action (`given…`); a setup action that reads the answer (`json`, `text`, `body`, `status`, `ok`, `headers`, …) or returns anything; in a setup action a request only stands alone as an awaited statement (`await x.post(…);`), so its answer is never kept, passed on or returned | Setup may use a test-only route on the new application; reading never does |
| R3-no-assert | drivers | `expect` from `@playwright/test`, under any name or through a namespace | Drivers act and read; specs assert |
| R3-no-fixed-wait | drivers, except `e2e/drivers/settle.ts` | `waitForTimeout`, `setTimeout`, `setInterval` | Wait for the page, not the clock |
| R4-no-target-branch | specs; helpers | specs: `.project`, `.baseURL`, `.metadata`, `test.info()`, `test.use(…)`, `process` (the environment, however reached), `.constructor`, the `baseURL` fixture, the test-info parameter; helpers: setting `baseURL` or `launchOptions` (only `playwright.config.ts` sets them) | Same spec, same expectation, on both applications |
| R5-naming | specs | a file not named `F-<feature>-<words>.spec.ts`; two files for one feature in one folder, or a pending file named apart from its feature's file in `specs/`; a `describe` title that is not a literal starting `[S-<story>]`; a story of another feature; a test outside its story's `describe` | One spec file per feature; results map back to stories |
| R6-no-focus | specs | `.only`, `test.skip`, `test.fixme`, `test.fail` (also as `test["skip"]`); an alias of `test` | A focused or skipped spec would hide results |

Known limits (contrived evasions the lint does not try to follow): an address built by joining strings
(`"/__" + "test/"`), a member name computed at run time (`x[name]`), code loaded from outside `e2e/`. The part review
reads the drivers for these.

## Rules it does not check

These are checked by reading in the part review (stage 9.3), with the bite checks:
- A driver does on each application what a user would do, and reads what a user would read. It never translates one
  application's output into the other's.
- A spec sets up legacy data only through its pages, and reads results only as a user would.
- A spec creates what it asserts on, and reads back only its own prefix (`sem-1-…`).
- Every driver function that reads a result, and every spec whose point is that something does not happen, fails when
  the application is broken (bite checks).
