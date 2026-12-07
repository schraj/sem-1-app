# Economy and fidelity review (stage 9.6): reviewer's report

- **Reviewer:** schraj-agentic-reviewer (Claude subagent; wrote none of the code under review)
- **Repository / commit:** `schraj/sem-1-app`, `main` at `fc32d232b2fa6c5aca0542e615b5f76f1af38118` ("A21: a database that stops answering counts as unreachable (#164)")
- **Date:** 2026-12-07
- **Read against:** `requirements/requirements.md`, `docs/quality-requirements.md`, `docs/system-design.md` (sections 4, 6, 9, 10, 12, 13.1 and statements A1-A37 of section 16), `docs/decisions/DR-01` to `DR-13`, `docs/design-changes.md` (entries 1-6).
- **Scope:** `app/`, `server/`, `scripts/`, `migrations/`, `e2e/` (drivers, support, fixtures, config), `test/support/`, `ci/`, and the configuration files. The legacy repository and the legacy application were not opened.
- **Tools run:** `npm ci`, `react-router typegen`, `npx knip@5` (unused files, exports and dependencies), grep. The knip output is quoted where it is used.

Severity: **high** means an approved decision or commitment does not match what is built and the log has no entry. **Medium** means a real duplication, gap or dead mechanism that a newcomer would trip on. **Low** means tidy-up.

---

## 1. Built but not asked for

**1.1** `server/config/config.server.ts:29,124`, `ci/start-app.sh:34`: the `TEST_ROUTES` setting is read, validated and set to `on` in every E2E start, but it switches nothing on, because no test-only route exists (see 6.1). It is a configuration flag with no effect. Its only test is a parse test (`test/unit/config.test.ts:38-40`, cited as QR-16's test). **Medium.** Fix I would accept: either remove the flag, the `start-app.sh` export and the config field, with the design change of 6.1, or build the routes. Do not keep a flag that gates nothing as the evidence for QR-16.

**1.2** `server/http/errors.server.ts:51-55,84-88`: errors that arrive before the pages with a 4xx status (for example a malformed percent-encoding) get a plain-text "Bad request" / "Not found". No story or statement asks for this. **Low.** Justified because without it a malformed address would give A22's 500 page for a client error. Record it in the design's §6.1 table.

**1.3** `server/http/errors.server.ts:70-74`, `server/app.ts:32`: a missing file under `/assets/` gets a plain-text 404 that bypasses the session and React Router. §6.1 says "anything else → 404 with a not-found page in the site's layout". **Low.** Justified because it stops asset misses from creating session rows. It is still a second not-found answer (see 4.6), so add one line for it to §6.1.

**1.4** `server/mail/transport.server.ts:14,18,38` (`trust?: { ca }` on `createMailTransport` and `verifyRelay`): a parameter only the tests use, in production code. **Low.** Justified because it adds a CA and cannot turn verification off (A24). Its use is limited to `test/integration/mail-transport.test.ts`.

**1.5** `server/http/headers.server.ts:18` (`Referrer-Policy: same-origin` on every response): A11 asks for it on the cancel page only. **Low.** Justified because it is stricter and costs nothing, and it is the conventional way to set it.

**1.6** `server/booking/booking.server.ts:16-17,28` (`MAX_ID` cap in `seminarNumber`): not stated anywhere. **Low.** Justified because without it a number above int4 would make PostgreSQL throw and give a 500 where legacy shows the list.

**1.7** `e2e/drivers/driver.ts:50-51` and `e2e/drivers/read.ts:118` (`Mail.received`): part of the driver's public reading contract, but no spec reads it. It is used only inside `read.ts` to sort. **Low.** Fix: drop it from the `Mail` type.

## 2. Dependencies

knip reports no unused dependency or devDependency. Each was checked by hand:

| # | Package | Needed by | Verdict |
|---|---|---|---|
| 2.1 | `@picocss/pico` | `app/root.tsx:3`, `app/failurePage.tsx:2` (DR-13) | needed |
| 2.2 | `@react-router/express` | `server/app.ts:5` (DR-02, DR-04) | needed |
| 2.3 | `@react-router/node` | `app/entry.server.tsx:4` | needed |
| 2.4 | `react-router`, `react`, `react-dom` | every page | needed |
| 2.5 | `argon2` | `server/auth/password.server.ts` (DR-05, A14) | needed |
| 2.6 | `express`, `express-session`, `connect-pg-simple` | `server/app.ts`, `server/session/session.server.ts` (DR-04, DR-05) | needed |
| 2.7 | `cookie` | `server/auth/destination.server.ts:3` (reading the `next` cookie, A7) | needed: Express parses no cookies without `cookie-parser`, and this is the maintained parser |
| 2.8 | `luxon` | `server/time/time.server.ts` only (DR-09; the lint rule restricts it there) | needed |
| 2.9 | `node-pg-migrate` | `scripts/migrate.ts`, `test/support/db.ts` (DR-03) | needed |
| 2.10 | `nodemailer` | `server/mail/transport.server.ts` (DR-07) | needed |
| 2.11 | `on-headers` | `server/http/redirectLocation.server.ts:6` | needed for A7's "empty destination redirects to the empty address" and "Array". Justified, but it exists only to reproduce a legacy quirk; see 6.7 |
| 2.12 | `pg` | `server/db/*` (DR-03) | needed |
| 2.13 | `rate-limiter-flexible` | `server/auth/addressLimit.server.ts` (DR-10) | needed |
| 2.14 | `tsx` (runtime dependency) | `npm start`, `npm run dev`, every `scripts/*` and `ci/start-app.sh` run TypeScript directly | **Low.** Justified as the simplest choice for a small app. A conventional production build would compile `server/main.ts` and drop the TypeScript loader at run time. No design section says which is intended, so state it in §9 |
| 2.15 | `@react-router/dev`, `vite` | build, development server (`server/main.ts:17`), `test/support/app.ts` | needed |
| 2.16 | `vitest`, `supertest`, `@types/supertest` | unit and integration tests | needed |
| 2.17 | `smtp-server`, `selfsigned` | `test/support/smtp.ts` (the TLS and AUTH relay QR-15 needs) | needed |
| 2.18 | `@playwright/test` | parity suite | needed |
| 2.19 | `eslint`, `@eslint/js`, `typescript-eslint`, `globals` | `eslint.config.js` (A31-A37 rules) | needed |
| 2.20 | `typescript`, `@types/node`, `@types/react`, `@types/react-dom`, `@types/express`, `@types/express-session`, `@types/connect-pg-simple`, `@types/luxon`, `@types/on-headers`, `@types/pg` | type-check | needed, each matches a used package |

No hand-written module duplicates one of these packages. No package is present without a user.

## 3. Hand-written code doing a library's job

**3.1** `server/time/time.server.ts:62-81` (`listDate`, `longDate`): hand-made tables of day and month names, while the design names Luxon for dates (DR-09). Luxon does this directly: `DateTime.fromISO(d).setLocale("en-US").toFormat("ccc d LLL yyyy")` and `"cccc d LLLL yyyy"`. **Low.** Justified in part, because locale data varies ("Sept" in some en-GB ICU builds, as `e2e/support.ts:82` notes). If kept, add one comment there saying why Luxon's `toFormat` is not used. Without it a newcomer will "simplify" it into a locale bug.

**3.2** `server/auth/addressLimit.server.ts:11-32` (`addressKey`, `expandIPv6`): a hand-written IPv6 parser and expander, plus IPv4-mapped detection. `ipaddr.js` already does exactly this (`ipaddr.process(a)` unmaps `::ffff:`, `toNormalizedString()` expands). It is the maintained library Express itself uses through `proxy-addr`, so it is already in the tree. **Medium.** Address parsing is security-relevant to A4 (a mis-expanded address gives a different key and a fresh allowance). Fix I would accept: replace it with `ipaddr.js` as a direct dependency, keeping the unit tests in `test/unit/sign-in-rules.test.ts`.

**3.3** `server/db/health.server.ts:15-53` (`databaseAnswers`): a hand-made `Promise.race` timeout with manual client destruction, around a pool that already has `connectionTimeoutMillis` and `query_timeout` (`server/db/pool.server.ts:21`). node-postgres accepts a per-query limit (`client.query({ text: "SELECT 1", query_timeout: limitMs })`), and on a timeout it already discards the connection the same way `withTransaction` relies on (design change 6). **Medium.** This is two mechanisms for "a database query has a time limit" (see 4.3). Fix I would accept: use pg's per-query `query_timeout` and `release(err)`, as `withTransaction` does. Alternatively, justify in the code why connect and query must share one 5 s limit.

**3.4** `server/http/errors.server.ts:15-16` (`escapeHtml`): a hand-written HTML escaper. `escape-html` is already in the tree through Express, and the other failure page is rendered by React (`app/failurePage.tsx`), which escapes by itself. **Low.** Fix: use `escape-html`, or keep it with a note that it is for the one bare-text answer of A21.

**3.5** `server/session/session.server.ts:59-77`: promisified wrappers around `regenerate` and `destroy`. **Low.** Justified: there is no maintained promise API in express-session, and the wrappers are small.

**3.6** `server/mail/relayHealth.server.ts:14-31`: a hand-written cache with in-flight sharing. **Low.** Justified: it is small, DR-07 sets the figure, and no library is named.

## 4. The same problem solved in more than one way

**4.1 Session: sign-in versus sign-out.** `app/routes/sign-in.tsx:28` calls `context.get(sessionContext).signIn(...)` directly. `app/routes/sign-out.tsx:8` calls the domain function `signOut` (`server/auth/signOut.server.ts:6-8`), and that function only calls `session.signOut()`. It contains no rule and exists only to match the design's list of domain functions (§4, "`signIn`, `signOut`, …"). **Medium** (A36 asks for one way). Fix I would accept, either of:
  - (a) both routes call the session API directly, and `signOut.server.ts` is deleted, with §4's list of domain functions corrected through a design-change entry; or
  - (b) the domain `signIn` returns a result and a small domain function owns "start a signed-in session", so both directions go through `server/auth`.

  (a) is the more economical, and A37 is unaffected because the session API is request state, not a rule.

**4.2 Trimming as PHP's `trim()` does.** The same regex is defined twice: `server/auth/signIn.server.ts:11` (`TRIMMED`, using `\x0B`) and `server/booking/booking.server.ts:32` (`TRIMMED`, using `\u000b`). A2 and A13 both say "the characters legacy trims (A2)", which is one rule. **Medium.** Fix: one exported `phpTrim` (for example beside `normaliseEmail`, or in a small `server/legacy/` helper), used by both.

**4.3 Time limits on the database.** There are two mechanisms: the pool's `connectionTimeoutMillis`/`query_timeout` (`server/db/pool.server.ts:21`, A21) and the hand-made race in `server/db/health.server.ts:40-52` (see 3.3). The detection of a timeout is also written in two places: `passedQueryLimit` (`pool.server.ts:35-37`, exact message) and `UNREACHABLE_MESSAGE` (`server/http/errors.server.ts:39`, the same message in a regex). **Medium.** Fix: one helper in `server/db/` that says whether an error is a query timeout, used by both. Health then uses pg's per-query limit.

**4.4 The database-unavailable answer is written twice.** `server/http/errors.server.ts:29-32` (`databaseUnavailableResponse`, for React Router) and `:79-82` (Express `errorHandler`) each log and build the same body. **Low.** Justified because there are two layers, but the Express branch can reuse the log line and body: one function that returns `{ status, contentType, body }`, used by both.

**4.5 Error handling in general (A36: "errors are handled in one place").** As built there are:
  - the Express `errorHandler` (`server/http/errors.server.ts:76-94`);
  - the root middleware, which handles only the settings read (`app/root.tsx:23-33`);
  - the root `ErrorBoundary` (`app/root.tsx:71-89`);
  - `onError` in `app/entry.server.tsx:39-42`;
  - local catches in `book` (unique violation, `booking.server.ts:125-129`) and `sendConfirmation` (`confirmation.server.ts:68-75`).

  The local catches are domain decisions and fine. The design itself (§4, §13.1 S4) accepts Express plus a root middleware plus the error boundary. What it describes ("the error hook in entry.server.tsx marks the request and a root middleware replaces the response") is not what is built (see 6.2). **Medium**, reported under 6.2.

**4.6 Not-found answers.** There are three: React Router's not-found page in the layout (`app/routes/not-found.tsx`, `app/root.tsx:73-80`), Express's plain "Not found" for assets (`errors.server.ts:72`), and Express's plain "Not found" for a 404 raised before the pages (`errors.server.ts:86`). **Low.** Justify 1.2 and 1.3 in §6.1, or route the latter two through the failure page.

**4.7 Page titles.** There are three ways: `meta` + `pageTitle` in routes (`app/title.ts`), a literal `<title>` in the `ErrorBoundary` (`app/root.tsx:76,84`), and a literal `<title>` in `app/failurePage.tsx:20`. The document head is also written twice: the `Layout` in `app/root.tsx:47-54` and `app/failurePage.tsx:16-23` (charset, viewport, stylesheet, icon). **Low.** Justified because the failure page must render without the router. Fix I would accept: one `Head` component (or a constant list of links) shared by `Layout` and `failurePage`, so the stylesheet and icon of A30 are named once.

**4.8 Reading request values.** Booking and sign-in use `String(form.get("x") ?? "")` (`app/routes/bookings.tsx:27-28`, `app/routes/sign-in.tsx:23-24`). Cancel uses `typeof token === "string" ? token : ""` (`app/routes/cancel.tsx:17-18`). The two differ for a multipart file field (`"[object File]"` against `""`). The seminar number (`seminarNumber`) and `next` (`destination.server.ts`) are each read one way, as A36 requires. **Low.** Fix: one helper `formText(form, name)` in `app/`, used by the three actions.

**4.9 Mail headers parsed twice in the E2E code.** `e2e/drivers/read.ts:106-110` parses the raw headers. `e2e/specs/F-03.02-confirmation-mail.spec.ts:15-19` (`header()`) re-parses `mail.raw` with the same code. `LINK_INTRO` is defined both in `e2e/support.ts:102` and `F-03.02…spec.ts:11`. **Low.** Fix: expose the parsed header values on `Mail` (as `headers`), or export `header()` from `support.ts`. Export `LINK_INTRO` once.

**4.10 Dates in the E2E code.** `e2e/support.ts:65-89` writes dates with `Intl` and its own tables, not with the server's `time.server.ts`. **Not a finding:** justified, because an oracle must be independent of the code it checks.

**4.11 Argon2 parameters.** `test/support/signIn.ts:7` repeats `{ type: argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 }` instead of calling `hashPassword` (`server/auth/password.server.ts:7`). **Low.** Fix: call `hashPassword`. Test setup is not an oracle here, and `test/unit/password.test.ts` checks the parameters separately.

**4.12 The `listSeminars(zone)` and `book({ settings })` signatures.** The list route computes the zone itself (`app/routes/list.tsx:10`, importing `siteZone` from `server/time`). The booking functions take `settings` and compute the zone inside (`booking.server.ts:74,102`). **Low.** Fix: give `listSeminars` the settings too, so no page derives the zone, which is a rule under A26 and A37.

## 5. Dead code

**5.1** `e2e/drivers/settle.ts:32-40` (`settleFromNow`): exported and never used (knip; grep finds no caller). **Low.** Delete it.

**5.2** `e2e/drivers/read.ts:5` (`Regions.header`), set in `e2e/drivers/legacy.ts:8` and `e2e/drivers/new.ts:11`: never read. **Low.** Delete it.

**5.3** `app/entry.server.tsx:48-49` (the re-export of `sessionContext`, `nonceContext`, `clientAddressContext`, `redirectLocationContext`): nothing imports it. `server/app.ts:8` imports `../app/context` directly, because `server/app.ts` is the server build's entry (`vite.config.ts:7`). The comment in `app/context.ts:1-2` saying "the host takes these key objects from the server build (entry.server.tsx re-exports them)" is no longer true. **Low.** Delete the re-export and correct the comment.

**5.4** `server/config/config.server.ts:29,124` (`testRoutes`) and `ci/start-app.sh:34` (`export TEST_ROUTES=on`): see 1.1. **Medium.**

**5.5** `e2e/pending/F-03.01-booking.spec.ts` and `e2e/pending/F-03.02-confirmation-mail.spec.ts`: two spec files still waiting outside the suites, so features F-03.01 and F-03.02 each have two spec files. The brief requires one spec file per feature and no pending spec at stage 9. Their tests (the envelope-sender regression, D-19/#139, and one F-03.01 test) run only on legacy under `E2E_PENDING`. **Medium.** Fix: move each test into its feature's file in `e2e/specs/`, with the exception entry the difference needs (or `@legacy-only` with its listed reason), and delete `e2e/pending/`.

**5.6** Unnecessary `export` on constants used only in their own module. knip lists them, and grep finds no other importer:
  - `DEFAULT_DESTINATION` (`destination.server.ts:6`)
  - `ARGON2_OPTIONS` (`password.server.ts:5`)
  - `FULL` (`booking.server.ts:14`)
  - `TOKEN_BYTES` (`token.server.ts:4`)
  - `MIN_SESSION_SECRET_LENGTH` (`config.server.ts:38`)
  - `passedQueryLimit` (`pool.server.ts:35`)
  - `BOOKING_LOCK_TIMEOUT` (`seminars.server.ts:51`)
  - `CROSS_SITE_REFUSAL` (`crossSite.server.ts:6`)
  - `DATABASE_UNAVAILABLE`, `databaseUnavailableBody` (`errors.server.ts:13,24`)
  - `collapseSlashes` (`slashes.server.ts:6`)
  - `cancelLink` (`confirmation.server.ts:41`)
  - `RELAY_CHECK_REUSE_S` (`relayHealth.server.ts:8`)
  - `MAIL_TIMEOUTS` (`transport.server.ts:8`)
  - `SESSION_IDLE_SECONDS`, `SESSION_COOKIE` (`session.server.ts:10-11`)
  - `DEFAULT_ZONE` (`time.server.ts:6`)
  - `QUIET_MS` (`settle.ts:9`)

  The exported types are also not imported elsewhere: `BookingView`, `SignInResult`, `BookingPage`, `BookingResult`, `SignInAccount`, `SampleData`, `UpcomingSeminarRow`, `NewBooking`, `CancellableBooking`, `FailurePage`, `ListedSeminar`, `Site` and `SeminarRow` (the one in `e2e/support.ts`). **Low.** These are not dead, since each is used in its own module. Many are the figures a decision record sets (DR-05, DR-06, DR-07), and exporting them names them for a reader. Justified as they stand. An alternative is to have the tests import the figures instead of repeating them, but that would weaken the tests' independence, so I would not ask for it.

**5.7** `ci/merge-check.mjs` and `ci/red-main-report.mjs`: knip reports them as unused files. **Not a finding:** they are command-line tools the brief requires (the merge rule; `docs/ci-cost.md`), run by hand, and `README.md:84` names the first.

**5.8** Process residue in source comments: `// --- added for e02e04 ---`, `// --- added for e01 ---`, `// --- added for e03 ---` and `// --- added for w7 ---` in `e2e/drivers/driver.ts:109,121,138,146`, `e2e/drivers/web.ts:13,16,100,108,132,163`, `e2e/drivers/legacy.ts:11,13` and `e2e/drivers/new.ts:14,16`. The brief says source comments do not cite work items. **Low.** Replace them with section headings named for what the methods do, or remove them (handover 14.5 would otherwise have to).

**5.9** `README.md:12` says "Built so far: the foundation and the sign-in form. Every other page comes in its own work item." This has been false since W4-W7. **Low** (fidelity of the README, not code). Fix it before the newcomer test.

## 6. Departures from the design without an entry in `docs/design-changes.md`

**6.1 The test-only routes of DR-12 are not built.** **High.**
- **Approved:**
  - DR-12's decision: "Specs set up anything else through test-only HTTP routes. Those routes exist only when the setting `TEST_ROUTES` is exactly `on`". Its summary: "Test-only routes under `/__test/`, write-only, return ids only. They create `sem-1-`-prefixed accounts, seminars and bookings, and move a prefixed seminar's date".
  - `docs/system-design.md`: §4 (`testSupport/  test-only routes`), §6.1 (the `/__test/…` row), §6.4 (the whole section, including "each route is listed in `server/testSupport/README.md`"), §8 (the row for test-only routes), §9 (`e2e-new`: "`TEST_ROUTES=on`"), and A16 ("When on, they refuse any record without the run's prefix, and they keep every header and check of A8 and A18").
- **Built:** there is no `server/testSupport/`, no `/__test/` route, no test of A16's "when on" clauses, and nothing in `server/app.ts` reads `config().testRoutes`.
  - The specs use only seeded data (`e2e/accounts.ts:1-8`; the driver has no `given…` actions).
  - The integration tests insert by SQL. Yet `e2e/COVERAGE.md:50` and `:69` say S-03.01.03 AC2 and S-03.03.04 are held by "an integration test with a seminar made through the test-only route" and "the test-only route that moves a seminar's date".
  - The spec lint's rule R3 (`e2e/lint/spec-lint.mjs:24`, `e2e/lint/README.md:19`) polices a mechanism that does not exist.
- **Why it matters:** not building the routes is the more economical choice, and it meets QR-16 in its strongest form (DR-12's own alternative a). But it changes an approved decision's text, which the brief says is never edited: a change of decision is a new record that names the one it replaces. It also leaves QR-16 and A16 "held" by a parse test of a flag that gates nothing, and COVERAGE names tests by a mechanism that is not there.
- **Fix I would accept:**
  - a new decision record replacing DR-12 with alternative a (no test-only routes; sample data plus SQL in integration tests);
  - entries in `docs/design-changes.md` for §4, §6.1, §6.4, §8, §9 and A16, for the reviewer to class;
  - removal of the `testRoutes` config field and the `TEST_ROUTES=on` export (or keeping the flag only if A16 is reworded so that the flag means something);
  - `e2e/COVERAGE.md:50,69` corrected to name the SQL-backed integration tests;
  - R3 kept as a guard, with its README saying the routes do not exist.

  The alternative is to build the routes as approved, and I do not ask for that.

**6.2 A21's "error hook" is not built; a database failure after the settings read gives A22's page, not A21's sentence.** **Medium** (A21 is a commitment).
- **Approved:**
  - §4: "the root middleware that turns a database failure into the bare sentence of A21 (with the error hook in entry.server.tsx), for pages and their data requests alike".
  - §13.1 S4: "the error hook marks the request and a root middleware replaces the response".
  - A21: "When PostgreSQL cannot be reached during a page request, the response is only the sentence…"
- **Built:**
  - `app/entry.server.tsx` exports no `handleError`. It never did: `git log -S handleError -- app server` finds no implementation.
  - The root middleware (`app/root.tsx:24-32`) catches only the failure of `loadSettings()`. It wraps neither `next()` nor the loaders and actions after it.
  - If PostgreSQL stops answering or refuses after the settings read in the same request, the error reaches the `ErrorBoundary` and the answer is the 500 page of A22, not A21's sentence with status 200. This happens in the list query, the booking transaction (including a `Query read timeout` at `QUERY_LIMIT_MS`, which design change 6 says "counts as unreachable"), and the cancel lookup.
  - The tests (`test/integration/failures.test.ts:44-115,219-258`) all make the first query of the request fail, so they cannot see this.
- **Fix I would accept:** have the root middleware also wrap `await next()` and the loaders. In React Router 8, a loader error is caught before middleware, so do it with `handleError` in `entry.server.tsx` marking the request plus the middleware replacing the response, as §13.1 describes. Add one integration test where the settings read succeeds and the page's own query fails as unreachable. The alternative is a design-change entry narrowing A21 to "the first database read of a request", classed by the reviewer (it would be `weaker`).

**6.3 A6's start-up warning is not built.** **Medium** (A6 is a commitment).
- **Approved:** A6: "when the site address is https and no proxy is trusted, the application warns at start that the cookie may not be set". §12's risk table names this warning as the early sign.
- **Built:** `server/main.ts` logs only the listening line and the relay warning (`:14,37`). No code compares `siteUrl` with `trustProxy`, and no test carries `[A6]` for it.
- **Fix:** about five lines in `server/main.ts` (or a `startupWarnings(cfg)` in `server/config/`) plus an integration or unit test tagged `[A6]`.

**6.4 A8's README warning and §12's "SQL that clears an address" are missing.** **Medium** (A8 is a commitment).
- **Approved:** A8: "the README warns that the application must be reached at the configured site address". §12: "the README gives the SQL that clears an address".
- **Built:** `README.md` has neither. It gives the SQL that clears an account lock (`:47`), not an address block on `sign_in_limits`.
- **Fix:** two short README paragraphs, for example `DELETE FROM sign_in_limits WHERE key = '<address>';` and "reach the site only at `SITE_URL`; a form sent from another address is refused (403)".

**6.5 The E2E half of A31, and the new-only E2E checks of §10, are not built.** **Medium.**
- **Approved:**
  - A31 "Check: lint, E2E".
  - §10's "New-only E2E" row: "hydration without console errors or CSP violations, no data request from any page (A31)", and "one header check (QR-20)".
  - §12: "the scaffold's smoke spec fails on any console error"; "the E2E check that no page makes a data request"; "the E2E console check fails on a CSP violation".
  - A18 "Check: integration, E2E".
- **Built:** no spec, fixture or driver listens for console errors, `pageerror`, CSP violations or `.data` requests (grep of `e2e/` finds none). A31 is held by the lint rules alone (`test/unit/eslint-rules.test.ts:13`). There is no E2E header check, so QR-20 and A18 are integration-only.
- **Fix:** an auto fixture in `e2e/fixtures.ts`, on the new project only, that fails a test on a console error or `securitypolicyviolation`, or on any request whose path ends in `.data`. Alternatively, a design-change entry dropping the E2E checks from §10, §12, A18 and A31's "Check", which would be `weaker`, since §12 names them as the early signs of three risks.

**6.6 The `frontend` job's render tests are not built.** **Low.**
- **Approved:** §9: "`frontend`: the React Router production build, and render tests of the route components". §10's level table and `e2e/COVERAGE.md:50` ("Unit test of the page's description rendering").
- **Built:** `.github/workflows/ci.yml:75-83` runs only `npm run build`, and `test/` has no render test of a component. The description's line breaks and "0" are held by integration tests on HTML (`test/integration/booking.test.ts:170` onward), which is adequate.
- **Fix:** a design-change entry for §9 and §10 saying route components are held by integration tests of the rendered HTML, and correct `COVERAGE.md:50`.

**6.7 How the destination's `Location` is sent.**
- **Approved:** A7 and S-01.01.11 (empty destination → empty address; a list → `Array`).
- **Built:** `server/http/redirectLocation.server.ts` (with the `on-headers` dependency) rewrites the `Location` header after React Router resolves it. §4 lists the parts of `http/` and does not list this one.
- **Judgement:** not a departure from a statement, since A7 asks for the outcome. But the mechanism is absent from §4's description of what Express does for every request. **Low.** Fix: add "redirect Location as given (A7)" to §4's `http/` line. Documentation only; no entry needed unless §4 is changed (then one entry).

**6.8 What I checked and found to match the design** (no finding):
- DR-01 (32-byte token, SHA-256 hash, `token.server.ts`);
- DR-03 (pg plus SQL plus node-pg-migrate SQL files, no foreign keys);
- DR-04 (Express 5 hosting React Router; body not parsed before React Router);
- DR-05 (express-session plus connect-pg-simple, argon2id m=19456 t=2 p=1, 1 440 s idle via the store's `touch`, `regenerate` and `destroy`, secret at least 32 characters);
- DR-06 (`FOR UPDATE` with `lock_timeout` 5 s, partial unique index, duplicate message on 23505);
- DR-07 (raw message, explicit envelope, timeouts, no retry, 30 s relay reuse);
- DR-08 (settings read per request; reference-data inserts missing rows only);
- DR-09 (Luxon only in `server/time`, enforced by lint);
- DR-10 (RateLimiterPostgres, migration-owned table, consume-then-reward, /64, `TRUST_PROXY=true` refused);
- DR-11 (addresses, 308 slash collapse, `(int)` reading per design change 4);
- DR-13 (Pico classless, unmodified, one icon at `/favicon.ico` per design change 5);
- §5's data model, column for column, in `migrations/`;
- §6.3's variables in `server/config/config.server.ts`.

---

## Summary of findings

| # | Category | Severity | One line |
|---|---|---|---|
| 6.1 | departure | **high** | DR-12's test-only routes are not built; no new decision record or design-change entry; `TEST_ROUTES` gates nothing; COVERAGE cites tests through routes that do not exist |
| 6.2 | departure | medium | A21's error hook is not built: an unreachable or timed-out database after the settings read gives the 500 page, not the sentence |
| 6.3 | departure | medium | A6's start-up warning (https site, no trusted proxy) is missing |
| 6.4 | departure | medium | A8's README warning and §12's "clear an address" SQL are missing |
| 6.5 | departure | medium | A31, A18 and §10/§12 E2E checks (console errors, CSP, no data requests, a header) are not built |
| 6.6 | departure | low | `frontend` render tests of §9/§10 are not built |
| 6.7 | departure | low | §4 does not mention the redirect-Location middleware |
| 4.1 | two ways | medium | sign-in calls the session API in the route; sign-out goes through a pass-through domain `signOut` |
| 4.2 | two ways | medium | PHP-trim regex defined twice (`signIn.server.ts:11`, `booking.server.ts:32`) |
| 4.3 | two ways | medium | two database time-limit mechanisms and two timeout detectors |
| 4.4-4.12 | two ways | low | duplicated DB-sentence emission; three not-found answers; three title mechanisms and two document heads; form-value reading; mail-header parsing in spec and driver; zone derived in a route; argon2 parameters repeated in test support |
| 3.2 | hand-written | medium | hand-written IPv6 expansion where `ipaddr.js` (already in the tree) does it |
| 3.3 | hand-written | medium | hand-made race timeout in the health check instead of pg's per-query `query_timeout` |
| 3.1, 3.4 | hand-written | low | date-name tables beside Luxon (partly justified); hand-written `escapeHtml` |
| 1.1 | not asked | medium | `TEST_ROUTES` flag with no effect |
| 1.2-1.7 | not asked | low | client-error mapping, asset 404, a test-only `trust` parameter, global Referrer-Policy, `MAX_ID`, `Mail.received`: each justified or trivial |
| 5.5 | dead / layout | medium | `e2e/pending/` still holds two spec files, so F-03.01 and F-03.02 each have two files |
| 5.1-5.3, 5.8, 5.9 | dead code | low | `settleFromNow`, `Regions.header`, the re-export in `entry.server.tsx`, work-item comments in drivers, stale README line |
| 2.x | dependencies | — | every dependency is used and needed; `tsx` at run time is justified but undocumented |

Counts: 1 high, 12 medium (6.2-6.5, 4.1-4.3, 3.2, 3.3, 1.1, 5.4, 5.5; 1.1 and 5.4 are one finding seen from two categories), and the rest low or justified.
