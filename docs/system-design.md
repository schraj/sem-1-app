# System design: Staff Development Seminars (rewrite)

Status: approved by the operator on PR #141 (review of 2026-12-07T06:44:03Z, round 2; `docs/design-review-log.md`).
The changes made after that approval, entries 1 to 12 of `docs/design-changes.md` and DR-14, were accepted by the
operator on #197 (https://github.com/schraj/sem-1-app/issues/197#issuecomment-7489817736); later entries are listed there with their status.
True at: requirements as published (`requirements/requirements.json`, commit `b685ec2` of this repository); legacy
commit `cd6344d` of `schraj/seminars-legacy`.

Read with: `docs/domain-briefing.md` (what the application is, with screenshots), `requirements/requirements.md`
(stories `S-…`, questions `Q-…`, suspected bugs `B-…`), `docs/quality-requirements.md` (`QR-…`), and the decision
records in `docs/decisions/`.

How to read this document. Section 16 holds the numbered statements (`A1`, `A2`, …): the rules the build must keep.
Statements marked **[commitment]** protect something for a member of staff or for the owner (access, data, secrets,
availability, what a user sees); the operator approves those. Everything else is the builder's choice, recorded so that
a newcomer can follow it. Figures (limits, timeouts, sizes) are set once in a decision record and cited, not repeated.

---

## 1. Context and constraints

Legacy is a small PHP 7.4 application on Apache with a SQLite database. A member of staff signs in, sees the list of
upcoming seminars (the list is public), books a place with an optional dietary note, receives a plain-text
confirmation mail with a cancel link, and cancels from that link without signing in. There is one role. Seminars,
accounts and settings are maintained directly in the database (briefing §1, Walkthrough C).

Fixed by the operator (not decisions):
- TypeScript at both ends, React in front, Node behind; PostgreSQL.
- First priority: a member of staff can do in the new application what they can do in legacy. Wording, fields, steps
  and outcomes stay as legacy has them. Differences are allowed only for the floor items, for defects that lose,
  corrupt or expose data or block a task, and for a new look with one styling approach.
- The floor: sign-in attempts limited; mail over TLS with authentication where offered; test-only routes off unless
  switched on; links never built from the `Host` header; the reference-data script creates no accounts; security
  headers; health reports unhealthy without the database or the mail relay; no stylesheet or image request fails.
- Economy: build only what a story, a quality requirement or a statement here asks for; conventional choices; one way
  per problem; no hand-written substitute for a named maintained library.
- Nothing is deployed in this run. CI is GitHub Actions on GitHub-hosted `ubuntu-latest`. Locally, Docker runs
  PostgreSQL and a mail catcher (Mailpit).
- One Playwright suite runs against legacy and against the new application through a driver per application.
- Directed by the operator in the design review (PR #141, round 1): React Router as the React framework, with domain
  logic kept apart from page logic so that pages can reuse it (DR-02); new addresses with no `.php` (DR-11).
- Decided by the owner on #197: legacy's list, sign-in and booking page addresses redirect permanently to the new
  ones; old cancel links stay as they are (DR-15).

No organization standards are given (section 11).

## 2. The requirements it answers

The whole of legacy is the build scope. Every epic is built:

| Epic | Features | Built by (parts, section 4) |
|---|---|---|
| E-01 Signing in and out | F-01.01 sign in, F-01.02 sign out, F-01.03 signed-in state | `server/auth`, routes `sign-in` and `sign-out`, the header in `app/root.tsx` |
| E-02 Finding a seminar | F-02.01 list | `server/seminars`, route `list` |
| E-03 Booking a place | F-03.01 form and rules, F-03.02 mail, F-03.03 cancel | `server/booking`, `server/mail`, `server/cancel`, routes `seminar`, `bookings`, `cancel` |
| E-04 Running the service | F-04.01 settings and configuration, F-04.02 administration by database, F-04.03 failure and every page | `server/config`, `server/settings`, `server/http`, scripts, the error boundary in `app/root.tsx` |

All 74 stories are in scope. The quality requirements QR-01 to QR-24 are answered by the statements in section 16;
the trace (`docs/trace.md`, stage 9) lists the tests that hold each.

How the open business questions are taken: each `req:question` item states the assumption the build proceeds on.
Those that shape this design are in section 15.

## 3. Decisions

Ranked by cost of reversal, then by how unsure the choice was. Each record holds the decision, a summary a
non-specialist can judge, the briefing sections to read first, and an appendix with the alternatives (each written
without seeing the others), the attack on them, and how the attack's findings were handled.

| Rank | Record | Decision | Chosen |
|---|---|---|---|
| 1 | [DR-01](decisions/DR-01-cancel-link.md) | How the cancel link identifies and protects a booking | random token, only its hash stored |
| 2 | [DR-02](decisions/DR-02-application-shape.md) | Shape of the application | React Router framework mode, rendered on the server and hydrated, document-level forms and links, domain logic in server-only modules |
| 3 | [DR-03](decisions/DR-03-data-access.md) | Data access and migrations | `pg` + hand-written SQL + node-pg-migrate SQL files |
| 4 | [DR-04](decisions/DR-04-server-framework.md) | Server framework | Express 5, hosting React Router |
| 5 | [DR-05](decisions/DR-05-sessions-and-passwords.md) | Sessions and passwords | server session in PostgreSQL (`express-session` + `connect-pg-simple`), argon2id |
| 6 | [DR-06](decisions/DR-06-booking-concurrency.md) | Booking under concurrent requests | seminar row lock in one transaction + partial unique index |
| 7 | [DR-07](decisions/DR-07-confirmation-mail.md) | Sending the confirmation mail | in the request after commit, nodemailer SMTP, raw message, no retry |
| 8 | [DR-08](decisions/DR-08-settings-and-administration.md) | Settings, reference data, administration | settings table read per request; SQL administration; reference-data script |
| 9 | [DR-09](decisions/DR-09-dates-and-time-zone.md) | Dates and the site time zone | Luxon in one module, one application clock |
| 10 | [DR-10](decisions/DR-10-sign-in-attempt-limit.md) | Sign-in limit beyond the account lock (its key and where the password is checked replaced by DR-16) | `rate-limiter-flexible` on PostgreSQL, failures per client address |
| 11 | [DR-11](decisions/DR-11-addresses.md) | Addresses | new addresses without `.php`; legacy's reading rules for `next` and the seminar number |
| 12 | [DR-12](decisions/DR-12-test-data-setup.md) | Test data setup on the new application | legacy's sample data + test-only routes behind a switch (the routes replaced by DR-14) |
| 14 | [DR-14](decisions/DR-14-no-test-only-routes.md) | No test-only routes (replaces DR-12's routes; not reviewed by the operator) | the sample data on both applications; integration tests write their own states |
| 13 | [DR-13](decisions/DR-13-styling.md) | The one styling approach | Pico CSS classless, unmodified |
| 15 | [DR-15](decisions/DR-15-redirects-from-legacy-addresses.md) | Redirects from legacy's page addresses (replaces DR-11 in part; decided by the owner on #197, not reviewed by the operator) | `301` from `/index.php`, `/login.php` and `/signup.php` to the new addresses, for GET and HEAD; old cancel links and other legacy files not found |
| 16 | [DR-16](decisions/DR-16-sign-in-key-and-password-check.md) | The sign-in allowance's key, where the password is checked, the count after a lock (replaces DR-10 in part; decided by the owner on #197, not reviewed by the operator) | failures per client address and account address together; the password verified with no connection held; the count starts again when a lock ends |

Not decisions (fixed by the constraints): the language, React, Node, PostgreSQL, Playwright for the parity suite,
GitHub Actions. Directed by the operator in the design review: React Router (DR-02) and addresses without `.php`
(DR-11); the records keep the alternatives and say what the direction costs.

## 4. Parts and boundaries

One repository and one npm package, Node 26 (pinned in `.nvmrc`), TypeScript in strict mode everywhere. React
Router 8 in framework mode (DR-02; spike S4 checked 7.18 and 8.5), hosted in Express 5 (DR-04).

```
server/              everything that runs only on the server; every module the pages import ends in .server.ts,
                     so the build fails if a page pulls one into the browser
  main.ts            starts Express: the middleware below, then React Router's request handler
  config/            reads and validates the environment once at start (the only reader of process.env), and the
                     messages written at start: the origin forms must come from (A8), the cookie warning (A6)
  db/                pg pool, type parsers, withTransaction, one repository module per table the application owns
                     (accounts, seminars, signups, settings; the session and limiter tables belong to their libraries)
  time/              Luxon wrapper and the application clock (the only importer of Luxon)
  settings/          per-request settings load
  auth/              sign-in, lock rule, address limiter, sign-out, password hashing
  seminars/          the list
  booking/           the booking page data and the booking transaction
  mail/              compose the confirmation, send it, relay health
  cancel/            token generation, lookup and cancelling
  http/              Express middleware: security headers and the per-request nonce, slash redirect, request log,
                     cross-site check of every form submission (before React Router's own origin check), session
                     (express-session) and the session API handed to React Router, the redirect whose Location is
                     sent exactly as given (A7), static files, health
app/                 the React Router application: pages only
  root.tsx           the whole document: head, header (signed-in box), main, footer; the error boundary; the root
                     middleware that turns a database failure into the bare sentence of A21 (with the error hook in
                     entry.server.tsx), for pages and their data requests alike
  routes.ts          the route table (section 6.1)
  routes/            one module per page: list, sign-in, sign-out, seminar, bookings, cancel; each loader or action
                     reads the request, calls one domain function from server/, and returns what the page shows
  entry.server.tsx   renders the document with the request's nonce
  entry.client.tsx   hydrates the document
scripts/             migrate, reference-data, sample-data, set-password
migrations/          .sql files (node-pg-migrate)
test/                unit and integration tests (vitest)
e2e/                 Playwright parity suite: specs/, drivers/legacy, drivers/new, pending/, lint/, targets.json
ci/                  scripts the pipeline runs (comparison, red-main, culprit search, tiers)
docs/                this document, decisions, requirements views, records the run produces
```

Boundaries:
- **Domain logic is apart from page logic** (the operator's direction, DR-02). The rules for signing in, booking,
  cancelling and listing, and all data access, live in `server/` as plain functions (`signIn`, `bookingRedirect`,
  `listSeminars`, `seminarForBooking`, `book`, `openCancel`, `confirmCancel`) that take values and return results.
  They know nothing of React, routes or requests, so any page, script or test can call them. A route module only
  reads the request, calls one domain function, and renders or redirects (A37). A route changes the session only
  through the session API in its load context: sign-in after `signIn` has accepted the attempt, sign-out (which has
  no rule beyond ending the session) directly.
- **Only `server/` talks to PostgreSQL, the mail relay and the environment.** The browser receives HTML, React
  Router's scripts and one stylesheet; every form and link is a whole-page request, and the browser calls no API of
  its own (A31).
- **Pages hold no rules and no data access.** Components render what their loader or action returned; the same data
  is rendered on the server and hydrated in the browser.
- **Express does what is the same for every request** (DR-04): headers, nonce, slash redirect, request log, cross-site
  check, session, the redirect Location sent as given, static files and health. Loaders and actions reach the session only through the session API in React
  Router's load context (current account, sign in with a new session id, sign out).
- **Time lives in `time/`; SQL in `db/`; mail in `mail/`; the environment in `config/`.**
- **The e2e suite** sees each application only through a browser and the mail catcher. There are no test-only
  routes (DR-14).

## 5. Data model

PostgreSQL, created only by migrations. Table and column names follow legacy's (`settings`, `accounts`,
`seminars`, `signups`) so that the administrator's SQL reads the same (S-04.02.*). Storage types are new; the brief
does not expect storage details to match.

| Table | Columns | Notes |
|---|---|---|
| `settings` | `name text primary key`, `value text not null default ''` | rows: `site_name`, `contact_email`, `mail_from`, `timezone`, `waitlist_enabled` (S-04.01.*) |
| `accounts` | `id serial primary key`, `email text not null`, `password_hash text not null`, `name text not null`, `department text not null default ''`, `active boolean not null default true`, `failed_logins integer not null default 0`, `last_failed timestamptz`, `last_login timestamptz`, `created_at timestamptz not null default now()` | no unique or case constraint on `email`, as legacy (S-04.02.03); `active` is stored and never read (S-01.01.07, S-04.02.06) |
| `seminars` | `id serial primary key`, `title text not null`, `description text not null default ''`, `seminar_date date not null`, `start_time text not null default ''`, `room text not null default ''`, `capacity integer not null default 20` | `start_time` is free text shown as stored; `seminar_date` is a real date (#138) |
| `signups` | `id serial primary key`, `seminar_id integer not null`, `account_id integer not null`, `name text not null`, `dietary text not null default ''`, `cancel_token_hash bytea not null unique`, `created_at timestamptz not null`, `cancelled_at timestamptz` | the booking; no foreign keys (DR-03); partial unique index on `(seminar_id, account_id) where cancelled_at is null` (A9); index on `seminar_id` |
| `session` | `sid text primary key`, `sess jsonb not null`, `expire timestamptz not null` | `connect-pg-simple`'s layout, created by migration; index on `expire` |
| `sign_in_limits` | `key varchar(255) primary key`, `points integer not null default 0`, `expire bigint` (the library's layout, spike S2) | created by migration, not by the library; one row per client address and account address (DR-16), the account address held only as its SHA-256 |

Records and their lives (briefing §1): an account is created and changed only by SQL; a seminar likewise; a booking
is created by a member and later possibly marked cancelled, never deleted (A12); a session row lives from the first
visit until idle expiry or sign-out; a limiter row lives until its window ends.

Scripts (section 14 lists what is not built):
- `npm run migrate`: applies pending migrations.
- `npm run reference-data`: inserts the settings rows with the shipped values (or values given in the environment)
  where absent; nothing else (A28).
- `npm run sample-data`: test data only. In one transaction it empties the four tables, restarts their numbering,
  and loads legacy's sample people, seminars (dates relative to today, as legacy's reset does) and bookings, with
  every setting at legacy's sample value. It refuses to run unless `ALLOW_SAMPLE_DATA=yes` is set (S-04.03.08,
  S-04.03.09).
- `npm run set-password -- <email>`: prompts for a password without echo and stores its hash on the account(s)
  with that email (DR-05). It never takes the password as an argument. Until it has run, an account inserted by SQL
  holds a value that is not a hash, and every sign-in to it fails like any other (A2).

## 6. Interfaces

### 6.1 Pages and forms (HTTP)

Addresses are the new application's own, with no `.php` (DR-11, directed by the operator). Bookmarks of legacy's
list, sign-in and booking page are redirected permanently to the new addresses (DR-15, decided by the owner on #197);
nothing else of legacy's is answered. A path with repeated
slashes is redirected (308) to the same path with single slashes, so the mailed link `<site address>//cancel?token=…`
that legacy's shipped site address produces still opens the cancel page. The seminar number is read from the path on the booking
page and from the form body only on a booking submission, as legacy's `(int)` reads a number: the leading number, with
any fraction or exponent, cut toward zero (`8abc` is 8, `1e1` is 10; no leading number is 0); legacy's cookie `id` and the form-over-address precedence no longer apply (section 14). The
destination `next` is read as legacy reads it: from a cookie of that name, else the submitted form, else the address.

| Method and address | Sign-in | What it does | Legacy page | Stories |
|---|---|---|---|---|
| `GET /` | no | the list of seminars from today in the site zone, by date then title (byte order) | `/`, `/index.php` | F-02.01 |
| `GET`/`HEAD /index.php` | no | `301` to `/`, whatever the query (DR-15) | `/index.php` | A38, F-02.01 |
| `GET`/`HEAD /login.php` | no | `301` to `/sign-in` with the query carried as it is, so a destination in the address still works (DR-15) | `/login.php` | A38, S-01.01.10 |
| `GET`/`HEAD /signup.php` | no | `301` to `/seminars/<the last id, as one encoded path segment>`, or to `/seminars` without an id; the booking page then reads the number (DR-15) | `/signup.php?id=` | A38, S-03.01.01-03 |
| `GET /sign-in?next=` | no | the sign-in form carrying the destination | `/login.php` | S-01.01.10 |
| `POST /sign-in` | no | a sign-in attempt; success: `302` to the destination; failure: the form again with the one message | `/login.php` | S-01.01.01-08, S-01.01.11 |
| `GET /sign-out` | no | signs out and `302` to the list, as legacy (no cross-site protection, S-01.02.01) | `/logout.php` | S-01.02.01 |
| `GET /seminars/<number>` | yes | the booking page for the seminar, or the closed message, or `302` to the list for an unknown seminar | `/signup.php?id=` | S-03.01.01-04 |
| `GET /seminars`, `GET /seminars/` | yes | `302` to the list (no seminar number, read as 0) | `/signup.php` (no `id`) | S-03.01.02 |
| `POST /bookings` (number in the form body) | yes | a booking attempt; the response is the result page itself (no redirect) | `/signup.php` (POST) | S-03.01.05-13, F-03.02 |
| `GET /bookings` | yes | `302` to the list (what a reload of a booking result asks for once the page has hydrated) | none | S-03.01.08 |
| `GET /cancel?token=` | no | the cancel question, or the not-found message | `/cancel.php?id=` | S-03.03.01, .03 |
| `POST /cancel` (token in the form body) | no | cancels; the response is the result page itself | `/cancel.php` (POST) | S-03.03.02-06 |
| `GET /health` | no | `200` or `503` with a one-line JSON body naming each check | none | QR-21, A20 |
| `/assets/…`, `/favicon.ico` | no | React Router's scripts, the stylesheet and the site icon, cacheable | none | QR-23, A30 |
| `/assets/…` naming no file | no | `404` with the plain text "Not found", answered before the session and the pages, so an asset miss makes no session | none | QR-23 |
| an address the server rejects before the pages with a client-error status (for example a malformed percent-encoding, `/%E0%A4%A`) | no | that status with the plain text "Not found" (404) or "Bad request" (any other), not the failure page of A22; the security headers are kept (A18) | none | A22 |
| `/__test/…` | no | nothing: answers as any unknown address; there are no test-only routes (DR-14) | none | QR-16, A16 |
| anything else, legacy's cancel page (`/cancel.php`), sign-out (`/logout.php`) and other files included | no | `404` with a not-found page in the site's layout; a form sent to such an address, or to one of legacy's three page addresses, gets React Router's `405` failure page | | S-04.03.10, A38 |

The sign-in form posts to its own address, `next` included, and carries `next` in a hidden field, so a refused
attempt shows the form again with the destination, and so does a reload of it.

React Router also answers each page's data request (`<address>.data`). These run the same loaders and actions, so
they pass the same checks (sign-in, cross-site, limits, headers); the application's own pages never request them
(A31).

The booking and cancel forms post the identifier in the body, not the address, as legacy's do. That is why a booking
submitted after the session has ended loses the seminar (S-01.03.03, B-07 kept): the sign-in destination is
`/bookings`, and after signing in its GET goes to the list, as legacy's does.

Wording, field labels, headings and titles are legacy's, word for word, as the stories quote them (A25).

### 6.2 The confirmation mail

Sent to the account's email address once per accepted booking, after the booking is committed. It is composed as a
raw message with exactly legacy's header set (To, Subject, From, Content-Type `text/plain; charset=utf-8`), legacy's
body text with CR LF line endings, and the cancel link `<site address>/cancel?token=<token>`. The site address is
used as configured; legacy's shipped value ends in `/`, which yields legacy's double slash (B-15 kept). It is handed
to nodemailer as a raw message with an explicit envelope (DR-07; spike S3). The booking's result page waits for the send and says
whether the relay took the mail (A23, D-21).

### 6.3 Configuration (environment)

Read once at start by `config/`, validated, and refused with a clear message when invalid (A15). A checked-in
`.env.example` documents every variable with safe example values; the local Docker compose file sets local values.

| Variable | Default | Meaning |
|---|---|---|
| `DATABASE_URL` | none (required) | PostgreSQL connection |
| `SESSION_SECRET` | none (required; minimum length set in DR-05) | signs the session cookie |
| `SITE_URL` | none (required) | base of every absolute link (A17) |
| `SMTP_HOST`, `SMTP_PORT` | none (required), 587 | the mail relay |
| `SMTP_SECURE` | `false` | implicit TLS (port 465 style) |
| `SMTP_REQUIRE_TLS` | `true` | refuse to send without TLS; `false` only in the development and E2E configurations, for the local mail catcher (A15, A24) |
| `SMTP_USER`, `SMTP_PASSWORD` | unset | authenticate when both are set |
| `MAX_LOGIN_ATTEMPTS`, `LOCKOUT_MINUTES` | 5, 15 | the account lock (S-04.01.07) |
| `SIGNUP_CLOSE_HOUR` | 17 | the closing rule (S-04.01.08) |
| `SIGNIN_ADDRESS_LIMIT`, `SIGNIN_ADDRESS_WINDOW_MINUTES`, `SIGNIN_ADDRESS_BLOCK_MINUTES` | DR-10's figures | the limit per client address and account address (DR-16) |
| `TRUST_PROXY` | unset (off) | a hop count or a list of proxy addresses when a proxy is in front; `true`, a range wider than /8 (IPv4) or /32 (IPv6), and ranges that together cover every address are refused at start (A4, A15) |
| `DEBUG` | `false` | shows the database error text before the "not available" sentence (S-04.01.09) |
| `PORT` | 3000 | listening port |
| `REFERENCE_SITE_NAME`, `REFERENCE_CONTACT_EMAIL`, `REFERENCE_MAIL_FROM`, `REFERENCE_TIMEZONE` | unset (the shipped values) | the values the reference-data script gives the settings rows it creates (section 5); read only by that script |
| `ALLOW_SAMPLE_DATA` | unset (never in `.env.example`) | `yes` lets the sample-data script empty and reload the tables (read by the configuration module, used only by that script) |

### 6.4 Test-only routes: none

The application has no test-only routes and no setting for them (DR-14, replacing DR-12's routes). Specs use the
sample data on both applications; integration tests write the states the pages cannot reach to their own database.

## 7. Appearance

One stylesheet, Pico CSS classless (DR-13), pinned, served from the application's own origin, unmodified, light
theme. React renders the whole document, so Pico's rules for `body > header`, `main`, `footer` apply. No inline
styles, no images other than one small site icon made for this application, no web fonts. Where legacy uses colour (red "Full", red error and green confirmation messages, grey
notes), the words already say it and stay as legacy's (S-04.03.06, QR-12). The new look is listed once in
`docs/differences.md` as an `approved-change`; QR-23's test visits every page and fails on any failed stylesheet or
image request.

## 8. Security

What legacy lacks and the new application adds, each with its statement:

| Concern | How | Statement |
|---|---|---|
| Passwords at rest | argon2id hashes only; dummy verification for unknown addresses | A14, A2 |
| Guessing passwords | legacy's account lock kept, its count starting again when a lock ends (D-22); a limit on failures per client address and account address added (DR-16) | A3, A4 |
| Sign-in bursts taking the database from other pages | the password is verified with no database connection held (DR-16) | A3 |
| Session fixation and replay | new session id at sign-in; server-side destroy at sign-out | A5 |
| Session cookie | `HttpOnly`, `SameSite=Lax`, `Secure` on an https site address, no expiry | A6 |
| Open redirect after sign-in (B-01) | only in-application paths are followed | A7 |
| Cross-site actions (B-06, B-16) | `Origin` and `Sec-Fetch-Site` checks on every form submission, data requests included; sign-out stays an unprotected link as in legacy | A8 |
| Cancelling other people's bookings (B-08) | unguessable token, only its hash stored; no referrer from the cancel page | A11 |
| Secrets | required at start, never in the repository | A15 |
| Test-only routes | none exist; their addresses answer as unknown addresses | A16 |
| Links | from the configured site address only | A17 |
| Headers (B-20) | CSP, no framing, no sniffing, no version banner, on every response; React Router's inline scripts run only with the request's nonce | A18 |
| Logs | no password, session id, token, query string or dietary note | A19 |
| Internal files (B-21) | the application serves only its pages (and their data requests), `/health`, `/assets` and `/favicon.ico` | A18, 6.1 |
| Mail transport | STARTTLS when offered, refusal when required and not offered, authentication when configured | A24 |

The residual risks are listed in section 12.

## 9. Build, CI and local run

**Local run.** `docker-compose -f compose.dev.yml up -d` starts PostgreSQL 17 and Mailpit. Then:
- `npm ci`, then `npm run migrate`, `npm run reference-data`, and optionally `npm run sample-data`;
- `npm run dev` starts Express with React Router's development build (Vite) in watch mode;
- `npm test` runs unit and integration tests;
- `npm run e2e:new` runs the suite against the new application.

The README gives the commands and the seeded sign-in (`anna.berg@example.org`).

**CI** (GitHub Actions, built in stage 6 with the `ci-pipeline` skill and the brief's "CI cost" and "CI tiers" rules):
- `backend`: type-check, unit and integration tests of `server/` and of the routes through Express, with PostgreSQL
  and Mailpit service containers.
- `frontend`: the React Router production build. The route components are held by integration tests of the rendered
  HTML (`backend`), not by separate render tests.
- `lint`: ESLint with the project rules (A31-A37), the spec lint with its fixture test.
- `e2e-new`: the new application started in the job (built, migrated, sample data loaded, the
  E2E sign-in limit), the suite in shards; starts at once beside the cheap jobs.
- `e2e-legacy`: `schraj/seminars-legacy-env@v1` starts legacy; the specs that the rules select run serially (one
  writer); starts only after `backend`, `frontend` and `lint` pass.
- `parity`: compares the two reports against the exceptions file; fails on zero tests or on any legacy shard that did
  not succeed.
- The design-change check (stage 9), the hourly schedule on `main`, and the red-main alarm. The evidence gate, which
  checked each work item's contract and evidence while the application was built, was removed at handover (#208).

## 10. Test strategy, and what parity cannot cover

| Level | Tool | Holds |
|---|---|---|
| Unit | vitest | pure rules: lock arithmetic, closing instant, date formats, note cut, number reading, destination check, token hashing, mail composition |
| Integration | vitest + supertest against the Express app hosting the React Router build, with real PostgreSQL and Mailpit or `smtp-server` | routes and their data requests, the rendered HTML of each page (no separate render tests), transactions, concurrency, headers, logs, health, failures, configuration, scripts |
| Lint | ESLint rules and a custom spec lint | where code may live and what it may call (A31-A37); spec and driver rules |
| Parity E2E | Playwright, one spec file per feature, drivers per application | every story's acceptance criteria on both applications; at the end of every test, on both, no script error, uncaught exception or CSP refusal on any page it opened and no request from a page's script (A31) |
| New-only E2E | Playwright | page titles and headings (QR-12), no failed stylesheet or image (QR-23), one header check (QR-20, A18) |

Test titles carry the ids they hold (`[A9]`, `[QR-09]`, `[S-03.01.08]`).

What parity cannot cover, and what holds it instead:
- **Races** (QR-09, QR-10, S-03.01.12, second and third AC): integration tests with concurrent requests. The B-10 fix is an
  `unobservable-fix` (the operator's answer on #137): legacy showed it once, but no spec can show it reliably without
  retries. It is established from the legacy code: the duplicate check, the capacity check and the insert are
  separate statements with no transaction or lock (`signup.php:23-27`, `:30-34`, `:45-48` at `cd6344d`), and the
  `signups` table has no uniqueness rule (`setup/schema.sql:29-37`). No legacy pin is written; the reviewer agrees on
  its work item before merge.
- **Failures of the database or the mail relay** (QR-05, QR-06, QR-07, QR-21): legacy's database and relay cannot be
  stopped from its pages. Integration tests only; the difference in status for other failures is listed.
- **Settings and administration by SQL** (F-04.01, F-04.02): specs may not change legacy's settings or seeded data.
  Integration tests on the new application, and the walkthrough C comparison in the user guide draft.
- **Idle expiry of a sign-in** (QR-11) and **clock-change closing** (S-03.01.06): no spec can wait 24 minutes or reach
  a clock-change day. Unit and integration tests with the clock or the stored expiry moved; `one-side-only` where a
  spec would be needed.
- **Headers, cookie flags, logs, hashing, reference data** (QR-08, QR-14 to QR-20, QR-22): legacy has none of them.
  Integration tests; the user-visible ones are listed as differences.
- **Reloading a form's result** (S-03.01.08 AC4, S-03.01.11 AC4, S-03.03.03 AC3, S-01.01.02): once hydrated, React
  Router turns the reload into a GET (spike S4). Specs reload only after the page has finished loading, on both
  applications, so the new application's outcome is the hydrated one every time; it is an `approved-change`
  difference, approved by the owner on #197 (section 14). Only the booking reload shows a different outcome: its
  legacy pin and a test of the new outcome are listed as exceptions. The cancel and sign-in reload specs assert what
  both applications show, pass on both, and need no exception.
- **Raw mail headers and envelope** (S-03.02.05): the parity mail spec compares what a reader sees and the header set;
  the envelope sender difference is an `approved-change`, approved by the owner on #197 (#139), and its specs on
  both sides are listed as exceptions.

## 11. Fit with the organization's standards

None are given. The design uses the conventional Node choices for each job (Express, `pg`, nodemailer, Vite,
vitest, Playwright, ESLint). Nothing here would block adopting a standard later.

## 12. Risks, each with what would show it early

| Risk | Early sign |
|---|---|
| Server and client render differ (hydration mismatch), for example on dates or the signed-in box | the scaffold's smoke spec fails on any console error; spikes S1 and S4 |
| A form or link without the whole-page setting starts client navigation, so behaviour depends on hydration timing | the lint rule of A31; the E2E check that no page makes a data request |
| A React Router upgrade adds an inline script or changes reload or form behaviour | the E2E console check fails on a CSP violation; the reload parity specs |
| `argon2` native module fails to install on a runner or a Mac | the scaffold's first CI run and first local `npm ci` |
| nodemailer adds or changes headers on a raw message, or the relay refuses raw UTF-8 subjects | spike S3; the parity mail spec |
| The per-address limit trips the E2E suite, or the E2E figure leaks into a default | E2E failures with the sign-in message; the QR-18 test asserts the defaults |
| Parity specs on legacy interfere through shared seeded data | a spec passes alone and fails in the suite; the legacy job runs serially on a fresh instance (#134) |
| Seminar lock contention under heavy booking | lock-timeout error pages in the log; the concurrent integration test's timing |
| The two-address test of the limiter cannot run on the runner | spike S2 |
| A database restart stops the process (an unhandled pool error) | an integration test restarts the database under the running app |
| Guessing across many accounts from one address, each up to the allowance (DR-16's cost) | many blocked-address log lines naming one client address (A4); the README gives the SQL that clears an address's blocks |
| Guessing on one account at five per lock period from many addresses (D-22 with DR-16's key) | many `POST /sign-in` lines answered 200 (each a failure) in the request log; an account whose `failed_logins` reaches the maximum again and again; members reporting that their right password is refused |
| `sign_in_limits` grows with the distinct emails typed from one address within a window (DR-16's key) | the table's row count; rows are deleted once their window ends (A19), and each attempt costs a password verification |
| Behind a TLS-terminating proxy without trusted proxies, the `Secure` cookie is never set | the start-up warning (A6) |
| The database-unavailable sentence depends on React Router's error hook and root middleware, which a later version may change | the integration test of A21 on a page and on its data request |
| Settings read per request become slow | request duration in the log; one indexed read per request |
| A newcomer adds SQL, time or environment reads outside their module, or rules inside a route | the lint rules (A32-A37) fail |

## 13. Spikes

Built before approval on `spike/…` branches that are never merged; results are recorded here when they arrive.

| Spike | Question | Effort limit | What each result changes |
|---|---|---|---|
| S1 `spike/ssr-hydrate` | Can Express render the whole document with React, embed props as JSON, and hydrate it from one same-origin script under a CSP with `script-src 'self'` and `style-src 'self'`, with native forms untouched and Pico linked? | 90 min | yes: DR-02 and DR-13 as written. No: hydrate a root element inside `body` and add the few layout rules Pico needs, recorded in DR-13. (Superseded for DR-02 by the operator's choice of React Router and spike S4.) |
| S2 `spike/address-limit` | Do 127.0.0.1 and ::1 give two client addresses on the runner? What table does `RateLimiterPostgres` expect? How is a store failure told from a block? | 90 min | yes: QR-14's test as written in DR-10. No: a second listener on another loopback address, or a test-only key function |
| S4 `spike/react-router` (added in the design review) | Can React Router framework mode, hosted in Express 5, behave like a classic server-rendered form application: document posts whose response is the result page, whole-page links, a strict CSP, the Express session, the bare database sentence? Does the current major behave the same? | 3 h | yes: DR-02 (c) and DR-04 as written. No on a point: list it as a difference, or run React Router without client scripts (DR-02's revisit) |
| S3 `spike/mail-raw` | Does nodemailer send a raw message unchanged (legacy's header set, raw UTF-8 subject, CR LF, trailing empty line)? Does STARTTLS with a test CA and authentication work against `smtp-server`? | 90 min | yes: DR-07 as written. No: compose with nodemailer's normal API and list the header differences |

Results: see section 13.1 (filled in when the spikes report).

### 13.1 Spike results

- **S3 (`spike/mail-raw`, commit `e71c46d`): yes.** nodemailer 10.6 sends a raw message byte for byte: no header added;
  a raw UTF-8 subject arrives intact without SMTPUTF8; CR LF and the trailing empty line survive; an empty sender
  gives `MAIL FROM:<>` and is accepted. Mailpit itself adds `Received`, `Return-Path` (when the sender is not empty)
  and `Message-ID` (when absent). `verify()` takes milliseconds. STARTTLS with a test CA upgrades and authenticates;
  `requireTLS` against a relay without TLS fails and sends nothing. Two findings change the design: nodemailer sends
  unauthenticated, in clear, without an error, when credentials are configured but the relay offers neither TLS nor
  authentication (now ruled out by A24); and raw mode escapes nothing, so header values must not carry line breaks
  (A29). DR-07 stands.
- **S1 (`spike/ssr-hydrate`, commit `ec0f0ff`): yes on every point.** Express 5 with React 19 renders the whole document
  (`renderToString` plus a doctype); props travel as `application/json` with `<` escaped; one Vite bundle calls
  `hydrateRoot(document, …)`; under `default-src 'self'; script-src 'self'; style-src 'self'; object-src 'none';
  base-uri 'none'; frame-ancestors 'none'; form-action 'self'` there were no console errors, CSP violations or failed
  requests; native form posts navigate as documents with and without JavaScript; Pico classless applies to
  `body > main`. Gotchas adopted: React's production build hides most mismatch warnings, so the E2E console check
  records `onRecoverableError`; React `style` props are blocked by the CSP (none are used); streaming render would emit
  inline scripts, so pages use `renderToString`. DR-02 and DR-13 stood. Superseded for DR-02 by React Router (design review round 1, spike
  S4); its Pico finding still holds and S4 confirms it.
- **S4 (`spike/react-router`, commit `0618393`, React Router 7.18.7): yes, with one limit.** 34 of 35 checks passed
  with the production build: document posts render the result page; `reloadDocument` links and forms make whole-page
  requests; the session reaches loaders and actions through a small API in the load context; Pico applies; no
  console error and no CSP violation under `default-src 'self'; script-src 'self' 'nonce-…'; style-src 'self'`. The
  limit: once the router has hydrated, a reload of a post's result sends a GET, not the post (the router replaces the
  history entry); only a page without client scripts keeps the re-post, and with scripts omitted all 33 applicable
  checks pass. Adopted from the gotchas: the slash path is redirected (308), because a rewrite breaks hydration;
  Express parses no form body before React Router; route discovery is set to `initial`, otherwise every page fetches
  a manifest; React Router's inline scripts carry the per-request nonce; its development build writes error messages
  into the page, so CI and E2E use the production build. Follow-up (commit `1e38b7f`): React Router 8.5.3 gives the
  same answers on every point (DR-02 takes the current major, 8); the load context is a typed context provider, whose
  keys the Express host must share with the built application. React Router's own origin check refuses a foreign
  `Origin` with a plain-text 400 before any middleware runs, so the cross-site check (A8) sits in Express before
  React Router and answers in plain text. The database-unavailable sentence (A21) is produced in one place for pages
  and data requests: the error hook marks the request and a root middleware replaces the response.
- **S2 (`spike/address-limit`, commit `8d7de57`; runner run 47751713766): yes.** With the server on `::`, connections
  over 127.0.0.1 and ::1 arrive as two client addresses on macOS and on `ubuntu-latest`; 127.0.0.2 works only on Linux.
  `RateLimiterPostgres` with `tableCreated: true` expects `key varchar(255) primary key, points integer not null
  default 0, expire bigint`, in that column order. A store failure rejects with an `Error`, a block with the library's
  result object. Adopted from the gotchas: the address is normalised (`::ffff:a.b.c.d` is `a.b.c.d`) before it is
  used as a key; the limit is reached at the figure itself (the attempt after the last allowed failure is refused);
  the database pool has an error listener so a database restart cannot stop the process (risk added). DR-10 stands.

## 14. What is deferred or not built

Built: everything legacy does (the build scope is the whole application). Not built, by intention, because legacy
does not have it and no story, quality requirement or floor item asks for it:
- account creation, password reset or change pages, administration pages, a waiting list, any report of dietary
  notes, notifications on cancellation, an audit log, "remember me" (S-01.01.09, Q-09, Q-10, Q-12, Q-15, Q-16);
- migrating legacy's data (out of scope);
- deployment (out of scope).

Fixed, each a difference listed in `docs/differences.md` with its kind (the defects rule; #140):

| Defect | Why the rule allows it | Kind |
|---|---|---|
| B-01 and B-02 destination after sign-in (A7) | a crafted link sends a member, just after typing their password, to another site | `legacy-bug` |
| B-03 plain-text passwords, B-04 numeric compare (A14, A2) | exposes passwords | `unobservable-fix` (with QR-22) |
| B-05 account stored with capital letters cannot sign in (A2) | blocks a task | `unobservable-fix` |
| B-06 (sign-in) and B-16 cross-site sign-in, booking, cancelling (A8) | creates, loses or exposes a member's data | `legacy-bug` (the booking pin runs in a browser that does not default cookies to `SameSite=Lax`) |
| B-08 numbered cancel links (A11) | exposes and loses data | `legacy-bug` |
| B-10 two active bookings for one person (A9) | corrupts data | `unobservable-fix` (the operator's answer on #137) |
| B-14 half a character stored (A13) | corrupts data; the note is never shown, so only the code establishes it | `unobservable-fix` |
| B-19 cut-off page with status 200 (A22) | a member cannot tell that nothing was done; legacy's pages reach it only through files B-21 removes | `unobservable-fix` |
| B-20 security headers (A18), cookie flags (A6) | floor; the cookie flags are part of the QR-24 fix | `approved-change` (headers), `unobservable-fix` (flags); the version banner is an internal no user reads and is not listed |
| B-21 internal files served (section 6.1) | exposes the schema and the database path | `legacy-bug` |
| Control characters in the sender setting (A29) | the setting could add mail headers | `unobservable-fix` |

Directed by the operator in the design review (PR #141) and approved by the owner on #197 (item 4), listed in
`docs/differences.md` as an `approved-change` (D-16):
- the new addresses: legacy's `.php` addresses answer "not found", except that the list, sign-in and booking page
  addresses redirect permanently to the new ones (DR-15); the seminar number is read only from the path
  (booking page) or the form (submission), so legacy's cookie `id` and its form-over-address precedence no longer
  apply (S-03.01.02 AC4, AC5) (DR-11).

Directed by the operator in the design review (PR #141) and approved by the owner on #197
(https://github.com/schraj/sem-1-app/issues/197#issuecomment-7489817736), listed in `docs/differences.md` as an
`approved-change` (D-17) with the operator's direction quoted:
- once a page has hydrated, reloading a booking, cancel or sign-in result sends a GET instead of the form again:
  every booking result (confirmation, closed, full, duplicate) reloads as the list (legacy repeats the attempt, so
  a confirmation reloads as "You already have a place"); a cancel result reloads as "could not be found" (as legacy's
  second confirmation); a refused sign-in reloads as the form with the destination and no message (legacy: another
  counted attempt). Nothing is booked, cancelled or counted by the reload (DR-02).

Not fixes, listed as regressions with a recommendation: the administrator's SQL (the seminar date column, timestamps
instead of epoch numbers, `password_hash` set by the password script, empty text instead of `NULL` for optional
columns; #138). Not a fix, an `approved-change` approved by the owner on #197: the mail envelope sender (#139).

Decided by the owner on #197 (https://github.com/schraj/sem-1-app/issues/197#issuecomment-7489817736), each an
`approved-change` in `docs/differences.md`:
- B-09: a seminar refuses bookings once its active bookings have reached its capacity, where legacy took capacity + 1
  (A10, D-23).
- the account lock (Q-02): the count of wrong passwords starts again from zero when a lock ends, so a lock is no longer
  renewed by one wrong password (A3, D-22; DR-16); a locked account keeps the wrong-password message (Q-03).

Kept although it looks wrong (the defects rule; #140): B-06 for sign-out, B-07, B-11 (except its wording: a
failed send is said on the page, D-21; a member whose mail was lost still has no other way to cancel), B-12 (as a
failure), B-13, B-15, B-17, B-18, B-22, inactive accounts signing in (Q-01).

## 15. Assumptions, each linked to its question item

| Assumption | Item |
|---|---|
| "React in front" is met by React Router rendering on the server and hydrating in the browser (the operator chose React Router in the design review) | #136 |
| The B-10 fix is classed `unobservable-fix` | #137 (answered by the operator) |
| Seminar dates are real dates; malformed SQL inserts are refused | #138 (confirmed by the operator) |
| The mail envelope sender is the configured sender; an empty sender gives a null envelope | #139 (confirmed by the operator) |
| Which legacy defects are fixed and which kept | #140 (confirmed by the operator) |
| Parity specs on legacy use seeded accounts and seminars | #134 (answer-soon) |
| Walkthrough data is written to legacy's database from inside its container | #133 (confirmed by the operator) |
| The cancel link uses an unguessable token with no sign-in | Q-13 #15 |
| Sign-in is also limited per client address and account address (the key decided by the owner on #197) | Q-04 #6, #182 |
| A sign-in lasts the idle period set in DR-05 and ends when the browser closes | Q-06 #8 |
| No waiting list; the switch keeps legacy's failing outcome | Q-09 #11 |
| Inactive accounts sign in | Q-01 #3 |
| Administration stays in the database | Q-15 #17 |
| Reference data is a separate script from sample data | Q-14 #16 |
| The count of wrong passwords starts again when a lock ends (decided by the owner on #197) | Q-02 #4 |
| Closed and full seminars keep their "Sign up" link | Q-07 #9 |
| Same-day seminars are ordered by title | Q-08 #10 |
| Past bookings stay cancellable | Q-11 #13 |

## 16. Numbered statements

Each statement says what is protected and the conditions a reviewer needs in order to attack it. "Check" names the
kind of test that will hold it; the trace names the tests. **[commitment]** marks what the operator approves.

### Access and identity

- **A1 [commitment] Booking needs a signed-in session; nothing else does.** A request to the booking page or a booking
  submission without a valid session is answered, before anything about the seminar is read, with a redirect to
  sign-in. A submission is not processed. In both cases the destination is the address that was requested, as legacy
  builds it: for a page request, that booking page; the booking form posts to an address without the seminar
  number, so after signing in a member whose session ended lands on the list, as in legacy (S-01.03.03). A page's
  data request is refused alike, with the page's own address as the destination. The list, sign-in, sign-out, the cancel page and
  health need no session. Check: integration, parity.
- **A2 [commitment] A sign-in succeeds only when all of these hold.** The client address is not blocked for this
  email (A4). The email,
  trimmed of the characters legacy trims (space, tab, line feed, carriage return, NUL, vertical tab) and with ASCII
  letters lower-cased as legacy does, matches an account's email: an exact match is preferred, and only when there is
  none is a match without regard to ASCII case used; where several match, the lowest id is used. That account is not
  locked (A3). The password verifies against the stored hash exactly as typed; a stored value that is not a readable
  hash is a failed attempt. Every other outcome leaves the session as it was and answers with the same status, the
  same page and the same message, with the email shown as trimmed and lower-cased above and the password empty. Every
  failure that A4 does not refuse takes one password verification and the same database reads, whether the email
  exists or the account is locked, so the time taken reveals neither; a refusal under A4 takes none, whatever the email.
  A success clears the account's count and records the time of sign-in. Check: unit, integration, parity.
- **A3 [commitment] The account lock is legacy's, except that its count starts again once a lock ends, and it holds
  under concurrent attempts.** Each wrong password for an existing, unlocked account adds one to its count and records
  the time. When the count reaches the configured maximum, the account is locked until the configured number of
  minutes after that last wrong password. While it is locked, attempts are refused whatever the password, with the
  one message of A2 (the timing of A2 still applies), are not counted, and do not move the time. A lock has ended when
  the count is at or above the maximum and the configured minutes have passed since the last wrong password, or no
  time of a wrong password is recorded; the next wrong password then counts as the first (DR-16, D-22). A successful
  sign-in, or an administrator, clears the count. Attempts on one account are decided one at a time: each attempt's
  outcome is decided and recorded from the count, lock and stored password as they stand once its password has been
  verified, before the next attempt on that account is decided; so a burst of simultaneous attempts cannot have more
  wrong passwords counted than the maximum allows, a right password decided after a lock began is refused, and an
  attempt whose account's password was changed after the attempt read it is refused and not counted. No database
  connection is held while a password is verified, so sign-in attempts cannot keep the other pages waiting for one.
  Figures: configuration (S-04.01.07). Check: unit, integration, parity.
- **A4 [commitment] Failed sign-ins are limited per client address and account address, also under concurrent
  attempts.** Every attempt takes one unit of the allowance of its client address together with its email as A2 reads
  it (trimmed and lower-cased), before any password is verified, and gets it back if it succeeds; so every failed
  attempt (unknown email, wrong password, locked account, empty fields, unreadable hash) counts and a success does not,
  and simultaneous attempts cannot exceed the allowance. Once a pair's allowance is used within the window, that
  client address's attempts with that email are refused for the block period without any password being checked or
  any account count changing, the refusal looks exactly like any failed attempt (A2), and one log line records the
  block, naming the client address and not the email. The same client address with another email, and another client
  address with the same email, keep their own allowances (DR-16). The store keeps the email only as a one-way hash.
  An IPv4 client is counted by its address, an IPv6 client by its /64 network. The client address is the connection's
  address unless proxies are configured as trusted, by hop count or by their addresses only; a setting that would
  trust any forwarded address is refused at start. Figures: DR-10. Check: unit, integration.
- **A5 [commitment] A sign-in is a server-side session.** Every successful sign-in issues a new session identifier,
  and an identifier the browser held before is not signed in. Sign-out deletes the session on the server, so a later
  request carrying the old cookie is not signed in. The session holds the account id and the name copied at sign-in.
  Check: integration.
- **A6 [commitment] How long a sign-in lasts.** A session ends once the idle period set in DR-05 passes without a
  request reaching a page or form handler; each such request restarts the period. The cookie has no expiry date, so
  it ends with the browser. It is `HttpOnly` and `SameSite=Lax`, and `Secure` when the site address is https; when the
  site address is https and no proxy is trusted, the application warns at start that the cookie may not be set.
  Every first visit sets it, signed in or not. Check: integration.
- **A7 [commitment] The destination after sign-in stays inside the application.** The destination is read from a
  cookie named `next`, else the form, else the address, as legacy reads it. It is followed as given only when it is
  either a path that begins with a single `/` not followed by `/` or `\`, or a relative path that contains no `\`, no
  scheme and no `:` before its first `/`; and in both cases contains no control character and neither begins nor ends
  with a space (a browser drops those, so `" //host"` would lead off the site). Any other destination goes
  to the list (B-01 and B-02 fixed). Legacy's other outcomes are kept: an empty destination redirects to the empty
  address, and a destination sent as a list redirects to `Array`. Check: unit, integration, parity.
- **A8 [commitment] Another site cannot sign a member in, book or cancel for them.** A form submission (sign-in,
  booking, cancel, whether sent as a page or as a data request) is refused with no effect when it carries an `Origin` header that is not exactly the origin of the
  configured site address (`null` included), or a `Sec-Fetch-Site` header of `cross-site` or `same-site`. A refusal is
  answered with status 403 and a one-line plain-text message, before any page code runs; nothing else is shown. A submission with neither header (an old browser) is
  accepted; the session cookie is `SameSite=Lax` besides (A6). The application logs the configured origin at start,
  and the README warns that the application must be reached at the configured site address. Sign-out stays a plain
  link, as in legacy (S-01.02.01). Check: integration.
### Data

- **A9 [commitment] At most one active booking per member per seminar, whatever the timing.** The database refuses a
  second booking that is not cancelled for the same account and seminar. The application answers such a refusal with
  legacy's duplicate message. Check: integration.
- **A10 [commitment] The booking rules hold at the moment of writing.** A booking is written only inside one
  transaction that holds a lock on the seminar's row. Under that lock the rules are checked in legacy's order, with
  "now" read after the lock is granted. The seminar must exist, else the list. It must not be closed (A26). The
  member must have no active booking on it (A9's message). The number of active bookings must be below the capacity:
  once it has reached the capacity the booking is refused with legacy's full message, so at most the capacity is ever
  taken, also by simultaneous bookings (the owner's decision on #197, D-23; legacy took capacity + 1, B-09). The seminar
  is full by the same condition under which the list shows "Full". When the seminar is full and `waitlist_enabled` is
  "1", nothing is stored, no mail is sent, and the error page of A22 is shown. A wait for the
  lock longer than DR-06's figure ends in the error page of A22. Every exit ends the transaction. Check: unit,
  integration, parity.
- **A11 [commitment] Only the holder of a booking's link can see or cancel it.** Each booking gets a random token of
  the size set in DR-01, drawn when it is stored. The mailed link is the configured site address followed by the
  cancel page's address with the token (DR-11). Only a one-way hash of the token is stored; the clear token is
  written only into the mail and into the cancel page sent to whoever presents it. The cancel page reads the value
  from its address; the confirmation reads it from the submitted form only (legacy's cookie `id`, its precedence and
  its leading-digit reading no longer apply, as part of the B-08 difference). The value is matched by the hash of the
  whole value. A value that matches no active booking whose seminar still exists (a number, a guess, a cancelled
  booking's token, nothing) gives legacy's not-found message, and opening and confirming behave alike. The cancel
  page is sent with a referrer policy that gives the token to no other site. Check: unit, integration, parity.
- **A12 [commitment] The application deletes no booking, account or seminar.** Cancelling records the time it was
  cancelled and frees the place at once. A cancelled booking stays stored and is no longer active. Check: integration.
- **A13 [commitment] What a booking keeps.** A booking keeps the seminar, the account, the account's name at that
  moment, the dietary note, the time it was made and the time it was cancelled. The note is trimmed of the characters
  legacy trims (A2) and then cut, with no message, to legacy's limit as QR-02 sets it, back to the last whole
  character (B-14 fixed). Check: unit, integration.
- **A14 [commitment] Passwords are never stored recoverably.** Only argon2id hashes are stored, with DR-05's
  parameters. No stored value equals a password. The administrator's password script reads the password from a
  prompt, never from its arguments. Check: unit, integration.

### Secrets, configuration and links

- **A15 [commitment] No unsafe default.** The application refuses to start when the session secret is missing or
  shorter than DR-05 requires, when the database address or the site address is missing, or when the proxy setting
  would trust any forwarded address (A4). The repository holds no production secret. Every default in the code is the
  safe value: the mail transport requires TLS unless told otherwise. Values that weaken a protection (the E2E sign-in
  limit, mail without TLS for the local mail catcher, permission to empty and reload the sample data) are
  set only in the E2E and development configurations (the CI jobs, the local end-to-end run and the local development
  compose file), never in the example configuration a live install copies. Check: integration, lint.
- **A16 [commitment] Test-only routes are off unless switched on.** The application has no test-only routes (DR-14),
  and no setting switches any on: every address under `/__test/`, read or sent, answers exactly as any unknown address,
  whatever the environment holds. Check: integration.
- **A17 [commitment] Links come from the configured site address only.** Every absolute link the application writes,
  including the cancel link in the mail, is built from the configured site address and never from any request header
  (`Host`, `X-Forwarded-Host`, `Origin`). A redirect within the application (after sign-in, after sign-out, for repeated
  slashes, to the list, from a legacy page address) names a path only. Check: integration.
- **A18 [commitment] Every response carries the security headers.** Every response, including pages, redirects, error
  and not-found pages, static files and health, carries a content security policy that allows only
  same-origin scripts, styles, images, forms and connections, forbids framing, objects and base changes, and allows no
  inline style and no inline script except those carrying a nonce drawn afresh for each response. It also carries a framing ban and `X-Content-Type-Options: nosniff`, and no header naming
  server software or versions (B-20). The one exception is the local development server, whose policy also allows its
  live-reload connection; it never runs in CI, E2E or the example configuration. Pages are marked not to be stored (`no-store, no-cache`); assets may be cached. Check:
  integration, E2E.
- **A19 [commitment] The log never holds secrets or personal notes.** The application writes one line per request
  (method, path without its query string, status, duration) and one per error, including a mail that could not be
  sent, to standard output. No line contains a password, a session identifier or cookie, a cancel token, a query
  string or a dietary note. What a page or its data request sends to the browser holds only what that page shows or
  submits: never a password hash, another booking's token or another member's data. Beyond the records the pages create, the application keeps only session rows (until the
  session ends) and failed-sign-in counts per client address and account address (until their window ends). Check: integration.

### Availability and failure

- **A20 [commitment] Health tells the truth.** `/health` answers 503 when PostgreSQL does not answer a query, or when
  the mail relay cannot be reached (and authenticated, when credentials are configured), and 200 when both can. The
  relay result may be reused for at most the time set in DR-07. Check: integration.
- **A21 [commitment] Database unavailable.** When PostgreSQL cannot be reached during a page request, the response
  is only the sentence `Database not available. Please try again later.` (with the error text before it when the debug
  setting is on), status 200 as legacy's, and nothing else of the page. A database that stops answering counts as one
  that cannot be reached: opening a connection and each query on an open one have a time limit (the query's longer
  than DR-06's lock wait), and a connection whose query passed its limit is discarded, never used again.
  Check: integration.
- **A22 [commitment] Any other failure gives an error status and a complete page.** An unexpected failure answers
  with status 500 and a complete page in the site's layout saying the request could not be completed. No partial
  booking or cancellation is kept (B-19 fixed). Check: integration.
- **A23 [commitment] A mail failure does not undo a booking.** The confirmation is sent once, after the booking is
  committed, and the result page is sent only once the relay has taken the mail or sending has failed. If sending
  fails, is refused or times out (timeouts: DR-07), the booking stands, the failure is logged, nothing is retried, and
  the member sees the booked page with legacy's first sentence followed by "The confirmation could not be sent to
  <email>." instead of legacy's claim that it was sent (the owner on #197, D-21). When the relay takes the mail, the
  page is legacy's. Check: integration.
- **A24 [commitment] Mail travels encrypted and authenticated where possible.** By default the transport requires TLS
  (STARTTLS or implicit) and refuses to send in clear; only a configuration that names a local mail catcher turns that
  off, and even then STARTTLS is used whenever offered. When credentials are configured, they are sent only over TLS
  and sending is refused unless the relay accepts them. When the relay offers authentication and no credentials are
  configured, health reports unhealthy (A20) and the application warns at start. No setting turns certificate
  verification off. Check: integration.
### What a user sees

- **A25 [commitment] Legacy's wording, fields, steps and outcomes.** Every page and the mail say and do what legacy's
  do (the stories' acceptance criteria), except where `docs/differences.md` lists a difference of an allowed kind.
  That includes:
  - titles of the form `<page> - <site name>`, and one main heading per page with legacy's wording;
  - labels tied to their fields;
  - the list as a table with column headings;
  - the response to a booking or cancel submission is the result page itself, not a redirect; what a reload of
    that page does is the difference listed in section 14.

  Check: parity, E2E.
- **A26 [commitment] One site time zone governs every date.** "Today" for the list, the closing instant and every
  date shown are computed in the zone named by the `timezone` setting: `Europe/London` when the setting is missing,
  UTC when it names no zone. The closing instant is the start of the day before the seminar, plus the configured
  closing hour counted as elapsed hours, as legacy computes it. Check: unit, integration, parity.
- **A27 [commitment] Settings apply on the next request.** The settings are read on every request. A change made by SQL
  shows on the next page and the next mail without a restart. Check: integration.
- **A28 [commitment] Reference data creates no accounts.** The reference-data script inserts only the missing settings
  rows. It never creates an account, a seminar or a booking, and it never overwrites a value. Check: integration.
- **A29 [commitment] Pages and the mail are UTF-8; the mail keeps legacy's form.** Pages are HTML in UTF-8. The mail is
  plain text in UTF-8 with exactly legacy's header set, the bare address in To, CR LF line endings, and legacy's
  closing lines. A control character in the recipient or the subject becomes a space, as legacy's mail function does;
  a control character in the sender setting also becomes a space, so the setting cannot add a header (an
  `unobservable-fix`). Check: unit, integration, parity.
- **A30 [commitment] Every page's stylesheet and images load.** Each page uses the one stylesheet of section 7 and one
  small site icon, both served from the application's own origin; the browser's default icon address answers with
  that icon. No stylesheet or image request a page makes fails, the icon's included. Check: E2E.
- **A38 [commitment] Bookmarks of legacy's three pages lead to the same pages (the owner's decision, DR-15).** A GET
  or HEAD of legacy's list, sign-in or booking page address answers a permanent redirect to the new address of that
  page: the list whatever the query; the sign-in page with the query carried unchanged, so a destination in it is read
  and checked as A7 says; the booking page with the last seminar number given as one path segment, or the address
  with no number when none is given, so the booking page's reading (A36) and sign-in first (A1) decide, and an
  unreadable or unknown number ends at the list. The Location is a path on this site that no query can turn into
  another site's address (A17). Only those three paths, exactly as legacy spells them, are redirected: legacy's cancel
  page, its sign-out and every other file answer as any unknown address, and a form sent to an old address is not
  redirected. Check: integration, parity.

### Builder's choices (recorded for newcomers; not commitments, except A31 and A37, which carry the operator's direction)

- **A31 [commitment] Pages are rendered by the server and hydrated, never driven, by the browser.** Every form
  submission and every link is a whole-page request, answered with a whole page, before and after the scripts have
  loaded. After hydration the browser makes no request of its own. The one outcome that differs once the scripts have
  loaded is a reload of a form's result (section 14). Check: lint, E2E.
- **A32 Every database query is parameterised and goes through one data-access layer.** Outside migrations and the
  scripts, nothing else issues a query; no query is built by joining strings. Check: lint.
- **A33 Every write of more than one statement runs in one transaction that is always ended, through one shared way
  of opening it.** Check: lint, review.
- **A34 Time comes from one place.** One part of the server reads the clock and does date arithmetic; no other part
  uses local-time date methods. Check: lint.
- **A35 Configuration is read in one place.** One part of the server reads the environment; the scripts use it too.
  Check: lint.
- **A36 One way per problem.** Pages are rendered one way, errors are handled in one place, and request values are read
  one way (the cookie-form-address order for `next`, and legacy's `(int)` reading for a seminar number). Check: review, lint
  where possible.
- **A37 [commitment] Domain logic is apart from page logic (the operator's direction).** The rules of signing in, booking, cancelling and listing, and every
  read or write of data, sit in server-only domain functions that take plain values and know nothing of pages,
  routes or requests. A page's server code only reads the request, calls domain functions, and renders or redirects
  with their results, holding no rule and no data access itself; a page's browser code imports no domain module, which fails the build. So two pages that
  need the same rule call the same function. Check: lint, build.
### Which statements answer which quality requirement

| QR | Statements | QR | Statements | QR | Statements |
|---|---|---|---|---|---|
| QR-01 | A26 | QR-09 | A9, A10 | QR-17 | A17 |
| QR-02 | A13 | QR-10 | A10 | QR-18 | A15 |
| QR-03 | A12 | QR-11 | A6 | QR-19 | A28 |
| QR-04 | A13 | QR-12 | A25 | QR-20 | A18 |
| QR-05 | A21 | QR-13 | A29 | QR-21 | A20 |
| QR-06 | A23 | QR-14 | A4 | QR-22 | A14 |
| QR-07 | A22 | QR-15 | A24 | QR-23 | A30 |
| QR-08 | A19 | QR-16 | A16 | QR-24 | A8 |

## 17. Commitments

The operator approves these statements and decisions. Everything else is the builder's choice.

- **Access:** A1, A2, A3, A4, A5, A6, A7, A8; DR-01 (token), DR-05 (server sessions), DR-10 (the limit's figures and
  store) with DR-16 (its key per client address and account address).
- **Data:** A9, A10, A11, A12, A13, A14; DR-06 (lock and index); DR-03 (no foreign keys that would block the
  administrator's removals).
- **Secrets and exposure:** A15, A16, A17, A18, A19.
- **Availability:** A20, A21, A22, A23, A24.
- **What a user sees:** A25, A26, A27, A28, A29, A30, A31, A37, A38; DR-02 (React Router with whole-page forms and links: pages
  and forms behave as legacy's except the reload difference of section 14); DR-11 (the new addresses, with legacy's
  reading of `next` and of the seminar number); DR-15 (redirects from legacy's three page addresses); DR-13 (one stylesheet, the new look).

## Change log

- Created in the design pull request.
- Design review round 1 (operator, PR #141): React Router framework mode with domain logic apart from pages (sections
  1, 2, 3, 4, 6.1, 6.4, 8, 9, 10, 12, 13, 14, 15, 17; A1, A8, A17, A18, A19, A25, A31 and A37 (both now
  commitments), A36; DR-02, DR-04, DR-13's spike citation); new addresses without `.php` (sections 6.1, 6.2, 14; A11;
  DR-11, DR-01); DR-03's reason about Kysely corrected; spike S4 added; spike S1 marked superseded for DR-02.
- After approval: status line updated to record the operator's approval (no statement changed).
- After approval: B-10's kind set to `unobservable-fix` as the operator answered on #137 (sections 10, 14, 15); entry 1 of `docs/design-changes.md`.
- After approval (part review, stage 9): no test-only routes (DR-14 replaces DR-12's routes; sections 3, 4, 6.1, 6.3, 6.4, 8, 9; A15, A16, A18), route components held by integration tests of the rendered HTML (sections 9, 10), the A31 browser check on both applications (section 10); entries 9, 10 and 11 of `docs/design-changes.md`.
- After approval (part review, stage 9): section 6.1 names the two plain-text answers given before the pages (a missing asset, a client error); entry 12 of `docs/design-changes.md`.
- After approval (answers round): the reload difference and the mail envelope sender are `approved-change` differences, approved by the owner on #197 (sections 10, 14); entry 13 of `docs/design-changes.md`.
- After approval (answers round): the owner's decision on #197 (item 4, #196): redirects from legacy's three page addresses (sections 1, 3, 6.1, 14, 17; A17; A38 added; DR-15 replaces DR-11 in part); entry 15 of `docs/design-changes.md`.
- After approval (answers round, the owner on #197 item 7): a seminar refuses bookings at its capacity (B-09 fixed; section 14, A10); entry 17 of `docs/design-changes.md`.
- After approval (answers round, the owner on #197): DR-16 replaces DR-10's key and where the password is checked, and
  the count starts again when a lock ends (sections 3, 5, 6.3, 8, 12, 14, 15, 17; A2, A3, A4, A19); after the
  review of PR #204, A2's same database reads and two risks in section 12; entry 16 of `docs/design-changes.md`.
- After approval (handover): section 9 no longer lists the evidence gate, removed at handover (#208); entry 19 of `docs/design-changes.md`.
