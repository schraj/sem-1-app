# Conventions

True at commit `38f4b49` (`main`, the last code change). Drawn from the numbered statements (`docs/system-design.md` section 16) and the
trace (`docs/trace.md`): where a statement holds a pattern, its number is given and the tests that carry that number
hold it. Every file named here exists at that commit.

One line per pattern a newcomer must follow: the pattern; a file to copy from; the check that enforces it, or "not
enforced"; the decision record (`docs/decisions/`), where one exists. "ESLint A3x" means the project rule in
`eslint.config.js` whose message starts with that number (run by `npm run lint` and the `lint` CI job, and held by
`test/unit/eslint-rules.test.ts`). "Spec lint Rn" means a rule of `e2e/lint/spec-lint.mjs` (listed in
`e2e/lint/README.md`, held by `test/unit/spec-lint.test.ts`).

## Where rules live

| Pattern | Copy from | Enforced by | Record |
|---|---|---|---|
| The rules of signing in, booking, cancelling and listing, and every read or write of data, live in server-only domain functions under `server/<area>/` that take plain values and return results; they know nothing of React, routes or requests, so any page, script or test can call them (A37) | `server/booking/booking.server.ts` (`openBookingPage`, `book`) | ESLint A37 (page code may not import `pg`, Luxon, `server/db/` or `server/time/`); that a page holds no rule is checked by review | DR-02 |
| A page's server code (loader, action, middleware) only reads the request, calls domain functions and renders or redirects with their result (A37) | `app/routes/seminar.tsx`, `app/routes/cancel.tsx` | ESLint A37 (imports); the rest by review | DR-02 |
| Every server module a page imports ends in `.server.ts`, so React Router's build refuses it in browser code | `server/cancel/cancel.server.ts` | ESLint A37 ("pages import only *.server modules"); `npm run build` (the `frontend` job) | DR-02 |
| An expected outcome (unknown seminar, refused booking, booking not found) is a value the domain function returns, a union tagged `kind`, and the page switches on it; exceptions are for failures only | `server/cancel/cancel.server.ts` (`CancelPage`), `app/routes/cancel.tsx` | not enforced | - |
| What is the same for every request (headers, nonce, slash redirect, request log, body limit, cross-site check, session, legacy address redirects, static files, health) is Express middleware in `server/http/`, wired in order in `server/app.ts`; never in a route | `server/http/slashes.server.ts` | not enforced | DR-04 |
| Request values are read one way: form fields with `formText`, the `next` cookie with `nextCookie`, the address asked for with `pageAddress`; a seminar number with `seminarNumber` (legacy's `(int)`); typed text trimmed as legacy trims it with `phpTrim` (A36) | `app/requestValues.ts`, `server/text.server.ts` | `test/unit/request-values.test.ts`, `test/unit/booking-rules.test.ts`; one way only: review | DR-11 |
| Page parts shared by several pages sit in `app/` beside the routes, not in `app/routes/` | `app/bookingPage.tsx`, `app/frame.tsx` | not enforced | - |

## Pages and how a route gets its data

| Pattern | Copy from | Enforced by | Record |
|---|---|---|---|
| A new page is one module in `app/routes/`, added to `app/routes.ts` before the catch-all `*` route; its title is `meta` with `pageTitle("<page>", matches)`, giving `<page> - <site name>`; one `<h1>` with legacy's wording (A25) | `app/routes/cancel.tsx`, `app/routes.ts`, `app/title.ts` | `e2e/specs/F-04.03-every-page.spec.ts` (titles and one main heading, QR-12) | DR-11 |
| A loader or action calls one domain function and returns what the page shows; the component renders `actionData ?? loaderData` and holds no rule | `app/routes/cancel.tsx` | ESLint A37; review | DR-02 |
| Every form and link is a whole-page request: `<Form ... reloadDocument>` and `<a href>`, never `Link`, `NavLink`, `useFetcher`, `useSubmit`, `useNavigate`, `useRevalidator`, `Await`; the browser makes no request of its own after hydration (A31) | `app/routes/sign-in.tsx` | ESLint A31; `e2e/specs/F-04.03-every-page.spec.ts`, and the `driver` fixture's check after every spec on both applications (`e2e/fixtures.ts`) | DR-02 |
| A form result is the result page itself, not a redirect (A25) | `app/routes/cancel.tsx` (`action`) | parity specs `e2e/specs/F-03.01-booking.spec.ts`, `e2e/specs/F-03.03-cancel.spec.ts` | DR-02 |
| Wording, labels, fields and steps are legacy's word for word, as the stories quote them; a label wraps or names its field (A25) | `app/routes/sign-in.tsx` | the parity suite (both applications, `parity` CI job) | - |
| The site settings are read once per request by the root middleware into `settingsContext`, never cached, so a change by SQL shows on the next page (A27) | `app/root.tsx`, `server/settings/settings.server.ts` | `test/integration/list.test.ts`, `test/integration/booking.test.ts` (`[A27]`) | DR-08 |
| What the Express host hands to loaders and actions travels as typed context keys (session, nonce, settings, client address, redirect location) | `app/context.ts` | `npm run typecheck` | DR-04 |
| Appearance is the one classless Pico stylesheet and the one site icon, both from this origin (`app/head.tsx`); no classes, inline styles or images; where meaning matters, it is said in text (A30) | `app/head.tsx`, `app/frame.tsx` | `e2e/specs/F-04.03-every-page.spec.ts` (no failed stylesheet or image, `@A30`); the content security policy (`style-src 'self'`, `server/http/headers.server.ts`) refuses inline style | DR-13 |
| An inline script carries the response's nonce (`useNonce`); none other runs (A18) | `app/root.tsx`, `app/nonce.tsx` | `test/integration/headers.test.ts` (`[A18]`); the fixture's check of CSP refusals at the end of every spec (`e2e/fixtures.ts`) | - |

## Sessions and sign-in

| Pattern | Copy from | Enforced by | Record |
|---|---|---|---|
| A sign-in is a server-side session (express-session, stored in PostgreSQL); a route reaches it only through `context.get(sessionContext)`: `current()`, `signIn()` (new session id) and `signOut()` (A5, A6) | `server/session/session.server.ts`, `app/routes/sign-in.tsx`, `app/routes/sign-out.tsx` | `test/integration/session.test.ts`, `test/integration/sign-in.test.ts`, `test/integration/sign-out.test.ts` (`[A5]`, `[A6]`) | DR-05 |
| A route calls `sessionContext.signIn` only after the domain function `signIn` accepted the attempt | `app/routes/sign-in.tsx` | `test/integration/sign-in.test.ts` | DR-05, DR-16 |
| A page that needs a signed-in member lists the `bookingGate` middleware first; its rule is the domain's `bookingRedirect` (A1) | `app/routes/seminar.tsx`, `app/signedIn.ts`, `server/auth/access.server.ts` | `test/integration/booking.test.ts` (`[A1]`) | DR-11 |
| The destination after sign-in is checked by `safeDestination` and sent exactly as checked through `redirectLocationContext` (A7) | `app/routes/sign-in.tsx`, `server/auth/destination.server.ts` | `test/unit/sign-in-rules.test.ts`, `test/integration/sign-in.test.ts` (`[A7]`) | DR-11 |
| Passwords are hashed and verified only with `hashPassword` / `verifyPassword` (argon2id); an administrator sets one with `npm run set-password -- <email>`, which prompts for it (A14) | `server/auth/password.server.ts`, `scripts/set-password.ts` | `test/unit/password.test.ts`, `test/integration/set-password.test.ts` (`[A14]`) | DR-05 |
| Failed sign-ins are limited per client address and account address (`takeAttempt` before verifying, `giveAttemptBack` on success); the account lock is decided under the account's row lock with no connection held while verifying (A3, A4) | `server/auth/signIn.server.ts`, `server/auth/addressLimit.server.ts` | `test/integration/sign-in-limit.test.ts`, `test/unit/sign-in-verifications.test.ts`, `test/integration/sign-in-row-lock.test.ts` | DR-10, DR-16 |
| Every form submission passes the cross-site check in Express before any page code runs; a route does nothing for it (A8) | `server/http/crossSite.server.ts` | `test/integration/cross-site.test.ts` (`[A8]`) | - |

## Data and the database

| Pattern | Copy from | Enforced by | Record |
|---|---|---|---|
| Only `server/db/` issues queries, one repository module per table the application owns; `server/session/` passes the pool to its store library; scripts call repository functions (A32) | `server/db/signups.server.ts` | ESLint A32 (`pg` importable only in `server/db/`, `server/session/`, `scripts/` and tests) | DR-03 |
| Every query is parameterised (`$1`, `$2`), never built by joining strings (A32) | `server/db/signups.server.ts` | not enforced (review) | DR-03 |
| A write of more than one statement runs in `withTransaction`, which always ends it; nobody else sends `BEGIN`, `COMMIT` or `ROLLBACK` (A33) | `server/db/pool.server.ts`, `server/booking/booking.server.ts` (`book`) | ESLint A33 | DR-06 |
| A rule that must hold at the moment of writing is checked under a row lock taken first (`lockSeminarForBooking`), on the row as read under that lock, never on a value read before it; the database holds it too where it can (a partial unique index) (A9, A10). A new rule of this kind gets a test that holds the seminar's row lock from a second connection, changes the state the rule reads, then commits, and shows the waiting booking decided on the new state: copy "[A10] [A26] judges closing with the time read after the seminar's lock is granted" in `test/integration/booking.test.ts`, and wait until the request is really waiting on the lock as `test/integration/sign-in-row-lock.test.ts` does (`pg_stat_activity`), not for a fixed time. A test that only reads the outcome does not show where the rule is decided | `server/booking/booking.server.ts`, `migrations/20261207100000002_signups.sql` | `test/integration/booking.test.ts`, `test/integration/schema.test.ts` (`[A9]`, `[A10]`); that a new rule is decided under the lock: only its own lock test | DR-06 |
| The application deletes no booking, account or seminar; cancelling sets `cancelled_at` (A12) | `server/db/signups.server.ts` | `test/integration/cancel.test.ts` (`[A12]`) | DR-03 |
| A schema change is a new plain-SQL file `migrations/<yyyymmddhhmmssmmm>_<name>.sql` with `-- Up Migration` and `-- Down Migration` sections, applied by `npm run migrate` (node-pg-migrate); an applied migration is never edited; no foreign keys that would block an administrator's removal | `migrations/20261207100000002_signups.sql` | every integration test runs all migrations on a fresh database (`test/support/db.ts`); `test/integration/schema.test.ts`; never editing an applied one: not enforced | DR-03 |
| A `date` column arrives as its `YYYY-MM-DD` text, never as a `Date` | `server/db/pool.server.ts` | `test/unit/time.test.ts`, `test/integration/list.test.ts` | DR-09 |
| The clock and date arithmetic live in `server/time/` (`now()`, `today()`, `bookingClosed()`); nothing else reads the clock, uses Luxon or a local-time `Date` method; tests move the clock with `setClock` (A26, A34) | `server/time/time.server.ts` | ESLint A34; `test/unit/time.test.ts` (`[A26]`) | DR-09 |
| The reference-data script inserts only missing settings rows and creates no account; test accounts and seminars come only from `npm run sample-data`, which refuses to run without `ALLOW_SAMPLE_DATA=yes` (A28) | `scripts/reference-data.ts`, `scripts/sample-data.ts` | `test/integration/reference-data.test.ts` (`[A28]`), `test/integration/sample-data.test.ts` | DR-08, DR-12 |
| There are no test-only routes; a test that needs a state the pages cannot reach writes it to its own database by SQL (A16) | `test/integration/cancel.test.ts` | `test/integration/test-routes.test.ts` (`[A16]`) | DR-14 |

## How errors travel

| Pattern | Copy from | Enforced by | Record |
|---|---|---|---|
| A route does not catch a database error: when PostgreSQL cannot be reached or stops answering, the answer is only the sentence `Database not available. Please try again later.`, status 200; the root middleware (with the error hook in `app/entry.server.tsx`) answers it for pages, `errorHandler` for Express, both from `server/http/errors.server.ts` (A21) | `server/http/errors.server.ts`, `app/root.tsx` | `test/integration/failures.test.ts` (`[A21]`) | - |
| Any other failure is thrown, not rendered by hand: the root `ErrorBoundary` draws `FailureContent` (status 500, the site's layout); a failure before the pages gets the same page from `errorHandler` and `app/failurePage.tsx`; nothing partial is kept (A22) | `app/root.tsx`, `app/failure.tsx`, `app/failurePage.tsx` | `test/integration/failures.test.ts` (`[A22]`) | - |
| Before the pages, three answers are plain text, never the failure page: the cross-site refusal (403), a missing asset (404 `Not found`), a client error such as a malformed address (`Not found` or `Bad request`); the security headers stay | `server/http/crossSite.server.ts`, `server/http/errors.server.ts` | `test/integration/cross-site.test.ts`, `test/integration/failures.test.ts` | - |
| An unknown address is the catch-all route's 404 page in the site's layout; only legacy's three page addresses redirect (A38) | `app/routes/not-found.tsx`, `server/http/legacyAddresses.server.ts` | `test/integration/failures.test.ts`, `test/integration/legacy-addresses.test.ts` (`[A38]`) | DR-15 |
| The log is one line per request (`requestLog`) and one per error (`console.error`), to standard output; no line holds a password, session id or cookie, cancel token, query string or dietary note (A19) | `server/http/requestLog.server.ts`, `server/mail/confirmation.server.ts` (`sendConfirmation`) | `test/integration/booking.test.ts`, `test/integration/sign-in.test.ts` (`[A19]`) | - |

## Mail

| Pattern | Copy from | Enforced by | Record |
|---|---|---|---|
| A mail is composed as raw text in `server/mail/` (legacy's headers, CR LF line endings) and sent through the one transport, `sendRawMail` (A29) | `server/mail/confirmation.server.ts` | `test/unit/confirmation-mail.test.ts` (`[A29]`), `e2e/specs/F-03.02-confirmation-mail.spec.ts` | DR-07 |
| The transport requires TLS unless the configuration names a local mail catcher, sends credentials only over TLS and never turns certificate verification off (A24) | `server/mail/transport.server.ts` | `test/integration/mail-transport.test.ts` (`[A24]`) | DR-07 |
| A mail is sent once, after the transaction commits; a failure is logged, never retried, and returned as a result the page reports; it never undoes the booking (A23) | `server/booking/booking.server.ts` (`book`), `server/mail/confirmation.server.ts` | `test/integration/booking-mail-failure.test.ts` (`[A23]`) | DR-07 |
| Every absolute link (the cancel link) is built from the configured `SITE_URL` (`config().siteUrl`), never from a request header; a redirect names a path only (A17) | `server/mail/confirmation.server.ts` (`cancelLink`) | `test/integration/booking.test.ts`, `test/unit/confirmation-mail.test.ts` (`[A17]`) | DR-01, DR-11 |
| A cancel link carries a random token; only its hash is stored (A11) | `server/cancel/token.server.ts` | `test/unit/token.test.ts`, `test/integration/cancel.test.ts` (`[A11]`) | DR-01 |

## Configuration and security

| Pattern | Copy from | Enforced by | Record |
|---|---|---|---|
| The environment is read only in `server/config/config.server.ts` (`config()`), validated once at start; a new variable is added to `Config` and `readConfig`, to `.env.example` and to `docs/system-design.md` section 6.3 (A35) | `server/config/config.server.ts` | ESLint A35; `test/unit/config.test.ts` | DR-08 |
| Every default is the safe value and the application refuses to start on a missing or unsafe one; values that weaken a protection (mail without TLS, sample data, the E2E sign-in limit) appear only in `.env.development` and the CI job environment, never in `.env.example` (A15) | `.env.example`, `.env.development` | `test/unit/config.test.ts` (`[A15]`) | - |
| Every response carries the security headers and a fresh nonce, set once in `securityHeaders`; a new kind of response needs nothing of its own (A18) | `server/http/headers.server.ts` | `test/integration/headers.test.ts` (`[A18]`) | - |
| `/health` answers 503 unless both PostgreSQL and the mail relay answer (A20) | `server/http/health.server.ts` | `test/integration/health.test.ts` (`[A20]`) | DR-07 |

## Naming

| Pattern | Copy from | Enforced by | Record |
|---|---|---|---|
| Server modules are `server/<area>/<camelCase>.server.ts`; route modules are `app/routes/<address>.tsx`, named for the address they answer | `server/auth/signIn.server.ts`, `app/routes/sign-in.tsx` | `.server` for what pages import: ESLint A37; the rest not enforced | - |
| Statement, story and record ids are cited in code comments where a rule comes from them (`A12`, `S-03.01.08`, `DR-06`, legacy `file:line at cd6344d`); comments explain the code, never a work item | `server/booking/booking.server.ts` | not enforced | - |
| Database tables and columns are `snake_case` | `migrations/20261207100000001_seminars.sql` | not enforced | - |

## Tests

| Pattern | Copy from | Enforced by | Record |
|---|---|---|---|
| Unit tests (pure rules, no database) are in `test/unit/`; integration tests in `test/integration/`; both run with vitest (`npm test`, the `backend` CI job) | `test/unit/booking-rules.test.ts` | the `backend` job (zero tests fails) | - |
| An integration test starts the whole application with `startApp()` (Express hosting React Router, a fresh migrated database of its own) and drives it with supertest; it reads modules as the application sees them through `load()` (the clock, the pool) | `test/integration/cancel.test.ts`, `test/support/app.ts` | the `backend` job | - |
| A test's or its `describe`'s title carries the numbers it holds: `[A12]`, `[QR-05]`, `[S-03.01.08]`; an e2e spec gives statements as Playwright tags (`{ tag: ["@A11"] }`); `npm run trace` regenerates `docs/trace.md` from them | `test/integration/booking.test.ts`, `e2e/specs/F-03.03-cancel.spec.ts` | not enforced: `npm run trace` lists a statement with no test as a row without one | - |
| A bite check shows that a statement's tests fail when its rule is broken: break the rule in one place in the application (never in a test), on a scratch copy never committed, run the tests that carry its number, and record the break, the tests that failed and the commit in `docs/bite-checks.yaml` (one entry per break: `number`, `broke`, `check`, `result` `bit` or `did-not-bite`, `ref`; the format is in the header of `scripts/trace.mjs`). The reviewer of the pull request makes or re-checks the breaks for a new or changed statement (stage 9.3); an author may record their own with `ref: "the author, …"`, until the reviewer's entry joins it. `docs/bite-checks-e2e.md` is the same record for the parity suite: specs whose point is that something does not happen, exceptions, and driver readers. Run `npm run trace` after adding or retitling a test or a bite entry: a statement whose row reads `not shown to bite` has no bite entry yet | `docs/bite-checks.yaml` (the A38 entries) | not enforced: `npm run trace` shows the row | - |
| One spec file per feature, `e2e/specs/F-<feature>-<words>.spec.ts`; one `describe` per story titled `[S-…] <story title>`; one test per acceptance criterion; ` @smoke` at the end of the title of a test that signs in or does one read or write per area | `e2e/specs/F-03.03-cancel.spec.ts` | spec lint R5-naming; `@smoke`: not enforced | - |
| A spec imports only `../fixtures` and acts and reads only through the `driver` fixture: no selector, no address but one read from a mail, no branch on the application | `e2e/specs/F-02.01-seminar-list.spec.ts` | spec lint R2-driver-only, R4-no-target-branch | - |
| A driver does what a person does and reads what a person reads; one implementation (`e2e/drivers/web.ts`), with only locations in `e2e/drivers/legacy.ts` and `e2e/drivers/new.ts`; it never intercepts a request, asserts, waits a fixed time, or translates one application's output into the other's | `e2e/drivers/web.ts`, `e2e/drivers/read.ts` | spec lint R3-no-interception, R3-no-assert, R3-no-fixed-wait; translating: review (`e2e/lint/README.md`) | - |
| No retries, no focused or skipped tests, on either application | `playwright.config.ts` | spec lint R1-no-retries, R6-no-focus | - |
| A test only one application can run ends its title with `@legacy-only` or `@new-only` and is named by its full title in `e2e/parity-exceptions.yaml`, with its kind, its difference (`D-…`) and the URL of the reviewer's approving review; a `legacy-bug` has two entries (the legacy pin and the new behaviour) | `e2e/parity-exceptions.yaml` | the `parity` job (`.agentic/skills/parity-e2e/scripts/parity.py compare`, `ci/check-exception-approvals.py`); `node ci/merge-check.mjs` rule 5 | - |
| On legacy a spec uses only the seeded data, signs in as the accounts `accountsFor` gives its file, marks every booking with `uniq("<file>")` in its note and cancels it through its own mail; it reads only mails received after its own `markMailbox()` | `e2e/specs/F-03.01-booking.spec.ts`, `e2e/support.ts`, `e2e/accounts.ts` | not enforced by lint (review; `e2e/README.md` rules 4 and 5) | - |
| A spec whose feature is not built waits in `e2e/pending/` (not in git while empty) only with an approved entry in `e2e/pending-allowed.yaml` | `e2e/pending-allowed.yaml` | the `parity` job (`--pending-allowed`, `ci/check-exception-approvals.py`) | - |
| What a spec cannot show on legacy (a long wait, a failure, the administrator's SQL) is not faked: it is listed in `e2e/COVERAGE.md` with the test level that holds it | `e2e/COVERAGE.md` | not enforced | - |

## Differences from legacy and the design

| Pattern | Copy from | Enforced by | Record |
|---|---|---|---|
| Behaviour a user can observe stays as legacy has it, even when it looks wrong, unless `docs/differences.md` lists the difference with one of its kinds; the legacy bugs kept on purpose are listed in `docs/system-design.md` section 14 | `docs/differences.md` | the parity comparison (`parity` job) for what a spec can see | - |
| A commit that changes `docs/system-design.md` or a decision record gets an entry in `docs/design-changes.md` naming the commit and the section or statement changed, classed by the reviewer; an approved record's decision and summary are never edited (a new record replaces it). A commit cannot name its own id, so write the entry in a following commit of the same pull request, naming the design commit's short id (the squash merge makes them one commit on `main`); leave the class to the reviewer, who gives it on that pull request | `docs/design-changes.md` | `ci/design-change-check.mjs` (the `design-changes` job) | - |
| A new rule gets the next free `A…` number at the end of `docs/system-design.md` section 16, at the level of behaviour (no test, file or function named), as a builder's choice. Only the owner makes a statement a `[commitment]` (section 17): propose it on the pull request and leave the mark off until the operator approves it there; never add or change a commitment mark yourself | `docs/system-design.md` section 16 (A38) | not enforced (review) | - |
| A feature legacy does not have is an `approved-change` only once the owner has approved it: if it is something a user does or sees, give it a story with the next free `S-…` id of its feature in `requirements/requirements.json` and `requirements/requirements.md`, saying it is new (the other stories are legacy's behaviour), so its tests can carry that id; an entry in `docs/differences.md` under `approved-change` quoting the owner's approval, and its rules as new statements (row above). Parity cannot set up what legacy lacks, so it is held by integration tests (and a `@new-only` spec only with an approved exception); list it in `e2e/COVERAGE.md` with the test level that holds it | `docs/differences.md` (D-16), `e2e/COVERAGE.md` | not enforced (review) | - |
