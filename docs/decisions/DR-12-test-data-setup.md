# DR-12: How tests set up data on the new application

Status: approved by the operator on PR #141 (review of 2026-12-07T06:44:03Z). Its test-only routes were not built and are replaced by [DR-14](DR-14-no-test-only-routes.md) (not reviewed by the operator); the sample-data script stands.

Chosen alternative: b (with a sample-data script that mirrors legacy's).

## Decision

The new application loads the same sample data as legacy through a test-data script. Specs set up anything else through test-only HTTP routes. Those routes exist only when the setting `TEST_ROUTES` is exactly `on`; otherwise they answer "not found".

## Summary

- **Chosen:** a sample-data script reproduces legacy's sample people, seminars and bookings (dates relative to today), so specs use the same seeded accounts and seminars on both sides (#134). Test-only routes under `/__test/`, write-only, return ids only. They create `sem-1-`-prefixed accounts, seminars and bookings, and move a prefixed seminar's date, for states the pages cannot reach. They refuse unprefixed names, and specs never read through them.
- **Costs:** setup is asymmetric (legacy has no such pages, so it uses seeded data); the sample data must be kept in step with legacy's; E2E runs need a higher sign-in limit (DR-10).
- **Rejected:** (a) seed-only makes specs depend on order and leaves many states unreachable; (c) writing to the database directly couples tests to the schema, and settings changes collide between parallel workers.
- **Revisit if** legacy gains a way to set up data, or specs need settings changes.

## Read first in the briefing

§2 "Getting ready"; §1 "People".

## Appendix A: the alternatives

Each alternative was written by a separate subagent that saw none of the others. They are reproduced as written; where the record's decision differs from the alternative's text, the decision and Appendix C govern.

### DR-12 alternative a: As legacy, no test-only routes; reset to a fixed seed before the suite

#### What it is
- The new application has **no test-only routes at all**. There is no switch to turn on, because nothing is behind one.
- A command-line script in the server package, `npm run db:reset-test` (a plain TypeScript script run with `tsx`, using the
  same `pg` client and migration runner as the application), does what legacy's `setup/reset.php` does: it drops and
  recreates the schema by running the migrations, runs the reference-data script (settings only, QR-19), then loads a
  **fixed test seed** that mirrors S-04.03.09: the same twelve sample accounts and passwords (hashed, QR-22), eight
  seminars dated relative to "today" in Europe/London (14 and 2 days ago, today, tomorrow, two in 7 days, 14 and 30
  days; one full), twelve bookings with one cancelled. Ids are assigned in order, as on legacy.
- It refuses to run unless `NODE_ENV=test` or an explicit `ALLOW_TEST_RESET=1` is set and the database name ends in
  `_test` (guard against wiping a real database). It is never reachable over HTTP.
- Playwright's `globalSetup` runs it once before the suite against the new application; on legacy the same hook runs the
  environment's `scripts/reset.sh` (locally) or relies on the fresh instance each CI job gets.
- Every spec works on seeded rows: it signs in as a seeded account and books seeded seminars. A spec that needs a state
  the seed lacks reaches it **through the pages** (book until full, five wrong passwords to lock), on both applications.
- In CI each E2E shard gets its own PostgreSQL service container and its own app process, so shards do not share data.
  Within a shard specs run with one worker, in a fixed file order.

#### How it meets the requirements
- **QR-16** is met in the strongest form: no route exists to be left on. Its test becomes "every known test-only path
  answers 404" over a list that is empty by construction, plus a lint that no route file registers under `/test`.
- **QR-19** is served: reference data (settings) and test seed are separate scripts; the integration test runs only the
  former on an empty database and counts no accounts. Q-14 is answered by that split.
- **S-04.03.08 / S-04.03.09** are reproduced as a developer tool; parity is helped because both sides start from the
  same sample data, so seeded ids, titles and "places left" numbers match on both applications.
- **Strains:** states the seed lacks and the pages cannot make: an empty list (S-02.01.06), a seminar on a clock-change
  day (S-03.01.06), the closing instant passing during a test (S-03.01.05), changed settings (S-04.01.01..03, S-04.01.05
  waiting list), an inactive account beyond the one seeded (S-01.01.07), the lock expiring after 15 minutes
  (S-01.01.04/05), the idle sign-in limit (QR-11). Each must become a variant seed, an integration test instead of a
  parity spec, or a `one-side-only` difference. The brief's rule that a spec creates data under its own `sem-1-` prefix
  and reads back only that prefix cannot be kept for accounts or seminars (the pages cannot create them); only booking
  dietary notes can carry it.

#### Costs
- **Build:** small. One script (~150 lines) plus the seed data, which is needed anyway for local runs and the README
  sign-in. No route, no switch, no auth for the route.
- **Run:** none in production; the script is not shipped behind any endpoint.
- **Test / CI:** reset takes well under a second. But specs share one data set per shard, so they must run serially
  inside a shard and in a known order, or reset between files (`beforeAll` calling the script: ~0.5 s per file on new,
  and on legacy a container reset per file, which CI's composite action may not expose). Fewer, longer shards; more
  setup steps inside specs (filling a seminar takes N bookings through the UI, each with a sign-in).
- **Newcomer:** easiest to learn; one command, the data is the one in the README. Hidden cost: a new spec must know
  what earlier specs did to the shared seed.

#### Risks and early signs
- **Order-dependent specs** (one spec books the place another expects free). Early sign: a spec passes alone and fails
  in the suite, or fails when shards are rebalanced; run the suite in reverse order once in CI to show it.
- **Untestable criteria** pile up as exceptions or new-only tests. Early sign: count, at stage 7, the acceptance
  criteria that need a state the seed cannot give; more than a handful means this choice is too weak.
- **Seed drift** between the new seed and legacy's `reset.php`. Early sign: a smoke spec that compares the seeded list
  page on both sides.
- **Legacy side cannot reset per file in CI** (one fresh instance per job, reset only by `docker exec`). Early sign: the
  first CI legacy job that needs a reset mid-suite.
- **Accidental wipe** of a non-test database by the reset script. Mitigated by the name/env guard; a unit test of the guard.
- Date-relative seed around midnight London time can shift "today" between reset and assertion; flaky near 00:00/17:00.

#### Cost of reversing it later
Moderate. Adding test-only routes later means: a guarded router module and its setting (QR-16 test then becomes real),
driver functions for setup on the new side, and rewriting each spec's setup from "use seeded row N" to "create my own
prefixed row", which touches most spec files. The reset script and seed stay useful for local runs, so nothing is lost.

### DR-12 alternative b: Test-only HTTP routes, mounted only when a setting switches them on

#### What it is
- A small router module in the server (`server/src/testSupport/routes.ts`), registered on the same HTTP server under one
  path prefix (`/__test/`), **only** when the setting `TEST_ROUTES=on` is present at start-up. Any other value, or no
  value, means the router is never registered, so those paths fall through to the ordinary "not found" handler and
  answer exactly like any unknown path (QR-16). The setting is read once by the same config loader as every other
  setting (strict parse: only the literal `on` enables; anything else is off and logged at start-up as "test routes off").
  No file in the repository sets it except the CI E2E job and the local E2E script (`npm run e2e:new`).
- Write-only routes, JSON in, ids out; none returns a page, a mail or a stored record's content:
  - `POST /__test/accounts` `{email, name, password, active?, failedLogins?, lockedUntilMinutesFromNow?}` - creates an
    account with the password hashed by the application's own hashing (QR-22); optional fields set up the lockout and
    inactive states (S-01.01.04..07) without spending five real attempts.
  - `POST /__test/seminars` `{title, daysFromToday, startTime, room, capacity, description?}` - the date is computed on
    the server as "today in the site time zone + n days" (QR-01), so specs never compute dates against the runner's
    clock; negative `n` gives past seminars, 0 today's, 1 tomorrow's (closing rule, S-03.01.05).
  - `POST /__test/bookings` `{seminarId, email, dietary?, cancelled?}` - inserts a booking directly (to fill a seminar
    to capacity or capacity + 1, S-03.01.09, or to make a cancelled one, QR-03); **sends no mail**, so the mail
    catcher only ever holds mails a user action caused.
- Each route validates that every name/email/title starts with `sem-1-` (the run's prefix rule) and refuses otherwise,
  so a test route can never touch seeded or walkthrough data.
- Inserts go through the same data-access module (and the same PostgreSQL tables and constraints) as the application;
  they bypass the business rules on purpose (closing time, capacity), since setup must create states a user could not.
- The new-application driver's `setup` functions (`e2e/drivers/new/setup.ts`) call these with Playwright's
  `APIRequestContext`; the legacy driver implements the same `setup` interface its own way. Specs never call routes.
- Routes are exempt from the cross-site check (QR-24) only because they exist only when switched on; they are not
  reachable in any configuration where that check matters.

#### How it meets the requirements
- QR-16 directly: off by default, "not found" when off; integration test starts the app with the setting absent,
  with `off`, `true`, `1`, empty, and asserts 404 identical to an unknown path on every test route.
- QR-01, S-02.01.x, S-03.01.05: relative dates computed in the site zone remove runner-clock flakiness around midnight.
- S-01.01.04..07, S-03.01.08/09, S-03.03.x, QR-03: states (locked, inactive, full, capacity + 1, cancelled) set up in
  one call, keeping specs short and within the record budget.
- Strains: S-03.01.06 (clock-change closing) and QR-11 (idle expiry) need a moved clock, which data setup cannot give;
  those stay integration tests with an injected clock, not parity specs. The waiting-list switch (S-03.01.10, Q-09) is
  a global setting; this alternative deliberately offers **no** settings route (shared state across parallel shards),
  so that story is held at integration level or by a separately started instance.
- QR-18/QR-19: the routes create data only at test time; the reference-data script stays account-free.

#### Costs
- Build: ~150 lines of route + validation code, one integration test file for QR-16, one for the routes themselves.
- Run: none in production (router not registered). In CI each setup call is one local HTTP request (milliseconds);
  no extra service or container.
- Test/CI: specs run in parallel shards because each creates its own prefixed records; no database reset between specs.
- Learn: one convention - "set up through `driver.setup.*`, read through pages and mail"; routes are ordinary HTTP
  handlers in the same framework, so a newcomer reads them like any other route.

#### Risks and early signs
- The setting leaks into a real deployment (env file copied): QR-16 test plus a start-up log line and a check that the
  server refuses `TEST_ROUTES=on` together with `NODE_ENV=production`. Shown early by the start-up test in CI.
- Setup drifts from what the application would store (e.g. a booking without the name snapshot, QR-04): routes share
  the data-access module and table constraints; a parity spec that books for real then reads the list catches drift.
- Routes grow into a read API (a driver "checks" state through them): spec/driver lint forbids any `GET` to
  `/__test/` and any use of a test-route response other than the returned id; routes return only ids.
- Bypassing rules hides a schema constraint the app depends on: constraint violations surface as 500s in setup, failing
  the spec at once.

#### Cost of reversing it later
Low. The routes sit behind one driver interface (`setup.createAccount/createSeminar/createBooking`); replacing them
(e.g. by direct database seeding from the test runner) changes only the new driver's setup file and deletes one router
module and its tests. Specs, the legacy driver and the application's own routes are untouched. The QR-16 test would be
rewritten to assert the replacement's own off-by-default rule.

### DR-12 alternative c: the test process writes to the new application's database directly

**What it is.** The new application has no test-only routes at all. The Playwright process holds its own PostgreSQL
connection (`pg` pool, URL from `E2E_DATABASE_URL`) inside the new-application driver's *setup* module only. Setup
functions (`createAccount`, `createSeminar`, `createBooking`, `setLockout`, `setSetting`) insert rows with the spec's
`sem-1-<agent>-` prefix; a per-file `afterAll` deletes rows carrying that prefix (bookings first, then seminars, then
accounts). To avoid a second copy of the schema, the setup module imports the server's own table definitions and its
password-hashing function from the server workspace package (e.g. the Drizzle/Kysely schema and the `argon2` wrapper
the server uses for QR-22), so a column rename or hash change fails type-checking in the e2e package, not at run time.
The connection refuses to open unless the database name ends in `_test` or `_e2e`, so a mis-set URL cannot write to a
real database. Reading results stays as the brief requires: pages and the mail catcher only; the DB handle is not
exported to specs or to the driver's read functions. Locally the database is the Docker PostgreSQL; in CI it is the
job's `postgres` service container, reachable from the runner on `localhost:5432` next to the started server.

**How it meets the requirements.**
- QR-16 (test-only routes off unless switched on): met in the strongest form: there is nothing to switch on; the
  shipped server contains no setup endpoint. The QR-16 test becomes "no route under the reserved test path answers
  other than not-found", which is weak because it proves an absence by design. It does *not* follow the brief's stated
  mechanism ("set up data through a test-only route"); the brief says *may*, so this is permitted but a departure from
  the expected shape that the design must state.
- Admin-by-database stories (S-04.02.01..06, S-04.01.x settings, S-04.02.05 clear a lockout): served naturally; the
  spec does on the new application literally what an administrator does on legacy (a row in the database), so
  "add a seminar, it shows on the next load" is set up the way the story describes it.
- Time-dependent setup: seminars at "tomorrow", "today 16:59", clock-change days (S-03.01.05/06), a lock that began
  16 minutes ago (S-01.01.04/05), a booking cancelled earlier (S-03.03.03, QR-03): any timestamp can be written
  directly, without a clock-override endpoint.
- QR-22: accounts get a real hash through the server's own function; the plain password stays in the spec.
- Strains: anything held outside PostgreSQL cannot be set up this way. If the sign-in rate limit (QR-14) or sessions
  live in memory, specs cannot reset or pre-fill them and must act through pages (acceptable: sign-in is through the
  page anyway). Server-side caches would hide writes; S-04.02.04 already requires settings read per request.

**Costs.**
- Build: small. About 150 lines of setup code, a guard, and a cleanup; no server code, no route, no auth for it.
- Run/CI: fastest setup (one SQL round trip per record, no HTTP); no extra server start-up flag. The CI job must expose
  the database to the test step (already true for a service container). Shards share one database, so the prefix must
  include the shard id; cleanup by prefix is cheap.
- Test: the spec lint must enforce "no DB reads outside setup/cleanup" instead of "no test-route reads" (lint rule:
  only `driver/new/setup.ts` may import `pg` or the schema; it exports no query that returns rows to a spec).
- Learn: a newcomer reads one file and the schema they already know; no extra surface in the server to understand.

**Risks and early signals.**
- Coupling to storage: setup bypasses the server's rules (normalisation of email to lower case, the 200-character
  note cut, booking-number generation), so a spec can create data the application could never create and pass or fail
  for the wrong reason. Early signal: a spec green on the new app but red on legacy for setup reasons; mitigate by
  calling the server's own normalisation helpers from setup and reviewing setup in 9.3.
- Drift between migrations and setup: caught at type-check if the schema is imported; if someone hand-writes SQL
  instead, the first migration that renames a column breaks every spec. Signal: the lint rule above failing.
- Temptation to read: a DB handle in the test process makes `SELECT` the easy way to assert. Signal: lint fixture
  that adds a read must fail; reviewer checks in 9.3.
- Safety: a test URL pointing at a non-test database. Signal: the name guard fails closed; integration test of the guard.
- Hidden state outside the DB (cache, in-memory limiter) makes a written row invisible. Signal: first spec that
  writes a setting and reloads.

**Cost of reversing it later.** Moderate and contained: replace the bodies of the five setup functions with HTTP calls
to a new test-only route (server route + enabling flag + QR-16 test), keep their signatures, so specs do not change.
The reverse costs a route, its auth/flag, and its tests; nothing in the shipped application depends on this choice.

## Appendix B: the attack

Written by a subagent that wrote none of the alternatives; it names the requirements it tested each against.

### DR-12 attack: how tests set up data on the new application

Tested against `requirements/requirements.md`, `docs/quality-requirements.md` (app repo `main`) and the brief's rules:
(R1) new side may set up through a test-only route, legacy side only through its pages; (R2) specs read results only as
a user would; (R3) drivers never read from a test API what a page or mail gives; (R4) QR-16 off unless switched on;
(R5) run rules: legacy data carries a unique `sem-1-` prefix, a spec reads back only its own prefix, seeded data is
never changed, under 200 records, one writer on legacy; each spec proven on legacy three times running.

#### A problem none of the three works through (it bears on each verdict below)
- **R1 + S-04.02.01/03 (admin by database):** legacy's pages cannot create an account or a seminar. On legacy, every
  spec must use seeded accounts and seeded seminars (S-04.03.09: 12 accounts, 8 seminars, ids 1-8). So the setup a
  spec can do is symmetric only for bookings. Any setup that creates a new account or seminar on the new side gives a
  spec different titles, ids, list positions (S-02.01.02 order by date then title) and places-left figures on the two
  sides.
- **R5 on legacy:** a booking's only free-text field is the dietary note, and S-03.01.07 says it is never shown again.
  So a legacy spec has no prefixed value it can read back. Bookings of seeded seminars by seeded accounts change the
  places left that other specs read (S-02.01.04), and with only about 12 accounts by 5 open seminars, the
  (account, seminar) pairs run out after a few runs (S-03.01.08 duplicate refusal). That limits the "three times
  running" proof unless legacy is reset between runs.
- **QR-14 vs the whole suite:** every spec signs in from one client address (127.0.0.1 in CI). The new per-address
  sign-in limit will trip partway through the suite on the new side only. None of the alternatives offers a way to
  raise the limit or reset it for tests. Serious for all three; only c mentions it, and c dismisses it.

#### Alternative a: no test routes; reset to a fixed seed before the suite
1. **R5 (seeded data never changed), S-02.01.04, S-03.01.09:** every spec books seeded seminars as seeded accounts.
   The full seminar (capacity 4) takes its capacity+1 booking once. After that, S-03.01.09 and every places-left
   assertion depend on spec order. The alternative names this as a risk but counts only a "reverse order once" check.
   Keeping the suite independent of order needs a reset per spec file on both sides, and on legacy in CI that is
   `docker exec`, which the composite action may not expose (a says so). **serious**
2. **Stage 7 "three times running" on legacy:** without a reset between runs, the second run gets "You already have a
   place" (S-03.01.08). With a reset, it touches the shared legacy instance that walkthrough data also lives on, and
   reset.sh wipes that data too. Not counted. **serious**
3. **R5 claim error:** "only booking dietary notes can carry [the prefix]". A note is never shown (S-03.01.07), so a
   spec cannot read it back as a user would. The prefix rule cannot be met at all on legacy, not partly. **minor**
4. **QR-16:** the test runs over "a list that is empty by construction". That checks nothing, and it does not bite in
   stage 9.3, since there is nothing to break. The lint "no route under /test" is the real check. Acceptable, but the
   claim of "strongest form" overstates a test that holds no assertion. **minor**
5. **S-01.01.04/05, S-04.02.05, QR-11, S-03.01.05/06, S-02.01.06, S-04.01.x:** these cannot be reached with the seed
   or through the pages. a lists them honestly. On legacy most of them cannot be reached from the pages either, so
   they would have become one-side-only or integration tests under any choice. The real loss is new-side E2E
   coverage of the lock expiry and the empty list. **minor**
6. **Locking a seeded account** (five wrong passwords, S-01.01.04) breaks every later spec that signs in as that
   account for 15 minutes on both sides. So a needs a dedicated seeded account per locking spec, and the seed has
   too few. **serious**
7. **Claim check:** "reset well under a second". Twelve slow password hashes (QR-22) plus migrations is nearer
   1-2 s. A reset per file across about 74 stories' specs adds minutes per shard. **minor**

#### Alternative b: test-only HTTP routes mounted only when `TEST_ROUTES=on`
1. **R1 + S-04.02.01/03 (see the shared problem):** b's routes must create `sem-1-`-prefixed accounts and seminars.
   The legacy driver "implements the same setup interface its own way", but legacy's pages offer no way to create
   either. So `createSeminar`/`createAccount` on legacy can only pick a seeded row. That is a driver choosing data
   for an application, and the seeded row may not have the shape asked for (for example a capacity of 2, or a date
   in 3 days). Titles, ids, list order and places left then differ between the sides, so every list assertion must
   be parameterized per side. Not counted. **serious**
2. **Claim error, CI cost:** "specs run in parallel shards because each creates its own prefixed records". That is
   true on the new side only. The legacy job shares one instance per job and seeded rows, so it still needs serial
   order or resets (shared problem). The parallelism benefit is half of what is claimed. **serious**
3. **S-04.03.09 / README sign-in ("Done when"):** b does not say whether the new application has the sample data. A
   seed script is needed anyway for the README sign-in and for the `@smoke` spec that signs in as anna.berg on both
   sides. Its cost, and keeping it in step with legacy's seed, are not counted. **serious**
4. **S-01.01.04 via `lockedUntilMinutesFromNow`:** on the new side, the lock is set up without the five attempts
   that are the subject of the story. The legacy driver must make the five real attempts. So the parity spec does not
   exercise the new side's lock-on-fifth-attempt. The fields also presume a lock-until column, which ties DR-12 to
   how the lockout is stored, while legacy keeps a count plus the last attempt time (S-04.02.05). **minor**
5. **R3:** the route returns the seminar id, and specs navigate to the booking page by that id. A user gets that id
   from the list link (S-02.01.05). Using the route's id instead of reading the list is borderline. The lint must
   still allow this one read. **minor**
6. **QR-20 / QR-24 while switched on:** b exempts the routes from the cross-site check. A local developer running
   with `TEST_ROUTES=on` exposes unauthenticated write routes to any page in their browser. Header coverage
   (QR-20) must include these routes, or the "every route" test excludes them silently. **minor**
7. **Q-09 / S-03.01.10, S-04.02.04:** b offers no settings route. Legacy cannot change settings from its pages
   either, so these were never parity-testable. Correctly left at integration level. **minor**
8. **QR-16 test** (absent/`off`/`true`/`1`/empty, and refusal with production) is concrete and can bite. No fault.

#### Alternative c: the test process writes to the new application's database directly
1. **R1 + S-04.02.01/03:** the same asymmetry as b (shared problem); c does not mention the legacy driver at all.
   **serious**
2. **Claim error, S-04.02.x "served naturally":** the spec cannot write legacy's database (R1: legacy through its
   pages only). So "the spec does on the new application literally what an administrator does on legacy" yields
   new-only tests, not parity. Those stories become one-side-only, as under a and b. The claimed advantage does not
   exist for parity. **serious**
3. **`setSetting` + parallel workers:** settings are global (S-04.02.04, read every request). A spec that changes the
   site name changes every page of every spec running beside it in the same database. c does not limit this to a
   serial project. **serious**
4. **Claim error:** "Shards share one database, so the prefix must include the shard id". On GitHub-hosted runners
   each shard job has its own runner and service container, so they share nothing. The real sharing is between
   workers inside one shard (point 3). **minor**
5. **QR-22 / normalisation bypass, B-05:** setup that skips the server's lower-casing can create an account with
   capital letters in its email. On the new side that tests a fixed path that legacy cannot reach. c's mitigation
   ("call the server's helpers") relies on discipline that no check enforces. **minor**
6. **Coupling cost:** the e2e package imports the server schema and the native password-hash module, so the
   Playwright job must build server dependencies and native bindings. CI time and install fragility are not counted
   in "fastest setup". **minor**
7. **QR-16:** c admits its test proves an absence by design. As with a, the test does not bite in 9.3; only the lint
   that bans routes under the reserved path does. **minor**
8. **QR-14 / in-memory state:** c accepts that the limiter cannot be reset, without counting that it trips across
   the suite (shared problem). **serious**
9. **R3 / R2:** the lint (only `setup.ts` imports `pg`, no row-returning export) is mechanical and can be tested on
   a fixture. No fault.

#### Worst finding per alternative
- a: serious. Seeded-data mutation makes specs depend on order on both sides. Locking seeded accounts and running each
  spec three times on legacy need resets that a does not count, and that CI's legacy job may not support.
- b: serious. Legacy cannot create accounts or seminars from its pages, so the shared setup interface is asymmetric.
  The claimed parallel isolation and the cost of the sample-data seed are not counted.
- c: serious. The same legacy asymmetry as b, plus a false claim that admin-by-database stories become parity-testable.
  Global settings writes collide across parallel workers.

## Appendix C: how the attack's findings on the chosen alternative are handled

- **Asymmetric setup: adopted.** The new application loads the same sample data as legacy (sample-data script). Specs use
  seeded accounts and seminars on both sides wherever legacy's seed has the shape they need. They use test routes on the
  new side, and seeded data on legacy, only where a state cannot be reached from legacy's pages.
- **Parallel isolation on legacy: adopted.** The legacy job runs its specs serially (one writer) on a fresh instance per
  job. The new job may shard.
- **Sample-data seed cost: adopted.** It is one SQL script, kept in step with legacy's sample data by a parity spec over the
  seeded list.
- **Lock set up without five attempts: rejected.** Specs make the five real attempts on both sides. The route sets no
  lock fields.
- **Route returns ids: kept.** Specs may navigate by an id the route returned only for prefixed records they created,
  and they reach the page through the list wherever the story is about the list.
- **Routes exempt from cross-site checks: rejected.** The routes keep every header and check, and the QR-20 test covers
  them when they are on.
- **Bookings created by route send no mail: kept.** Bookings whose link a spec needs are made through the pages.

## Change log

- Created in the design pull request.
- After approval: status line updated to record the operator's approval.
- After approval (part review, stage 9): status line names DR-14, which replaces the test-only routes; decision and summary unchanged. Logged in `docs/design-changes.md` (entry 9).
