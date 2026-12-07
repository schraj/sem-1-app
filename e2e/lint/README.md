# Spec lint

`node e2e/lint/spec-lint.mjs` checks the parts of the parity suite's rules (CLAUDE.md stage 7, `e2e/` layout) that a
machine can check. `npm run lint` runs it, and so does the `lint` job in CI. Each rule has a fixture in
`fixtures/<rule>-…/` that breaks it and nothing else, plus `fixtures/clean/`, which keeps every rule.
`test/unit/spec-lint.test.ts` checks that each fixture fails on its own rule only, and that the suite in this
repository passes.

## Rules it checks

| Rule | Where | What it refuses | Why |
|---|---|---|---|
| R1-no-retries | specs, drivers, fixtures, `playwright.config.ts` | `retries` other than 0; code reading the retry count; `expect(…).toPass()` | No retries on either target: a test that fails and then passes is flaky, not passed |
| R2-driver-only | specs | imports from anywhere but `../fixtures`; the `page`, `context`, `browser` or `request` fixtures | Specs talk only to a driver |
| R3-no-interception | drivers | `route`, `routeFromHAR`, `routeWebSocket`, `unroute`, `setExtraHTTPHeaders`, `setOffline` | A driver never intercepts a request or answers one on an application's behalf |
| R3-test-route-setup-only | drivers | a `/__test/` address outside a setup action (`given…`); reading what a test-only route answers | Setup may use a test-only route on the new application; reading never does |
| R3-no-assert | drivers | `expect` | Drivers act and read; specs assert |
| R3-no-fixed-wait | drivers (except `settle.ts`) | `waitForTimeout` | Wait for the page, not the clock |
| R4-no-target-branch | specs | `….project` | Same spec, same expectation, on both applications |
| R5-naming | specs | a file not named `F-<feature>-<words>.spec.ts` (one file per feature); a `describe` title not starting `[S-<story>]`; a story from another feature | One spec file per feature; results map back to stories |
| R6-no-focus | specs | `.only`, `test.skip`, `test.fixme`, `test.fail` | A focused or skipped spec would hide results |

## Rules it does not check

These are checked by reading in the part review (stage 9.3), with the bite checks:
- A driver does on each application what a user would do, and reads what a user would read. It never translates one
  application's output into the other's.
- A spec sets up legacy data only through its pages, and reads results only as a user would.
- A spec creates what it asserts on, and reads back only its own prefix (`sem-1-…`).
- Every driver function that reads a result, and every spec whose point is that something does not happen, fails when
  the application is broken (bite checks).
