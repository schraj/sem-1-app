# System design: Staff Development Seminars (rewrite)

Status: proposed in the design pull request; not yet reviewed by the operator.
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

No organization standards are given (section 11).

## 2. The requirements it answers

The whole of legacy is the build scope. Every epic is built:

| Epic | Features | Built by (parts, section 4) |
|---|---|---|
| E-01 Signing in and out | F-01.01 sign in, F-01.02 sign out, F-01.03 signed-in state | `server/auth`, `web/pages/SignIn`, layout header |
| E-02 Finding a seminar | F-02.01 list | `server/seminars`, `web/pages/List` |
| E-03 Booking a place | F-03.01 form and rules, F-03.02 mail, F-03.03 cancel | `server/booking`, `server/mail`, `server/cancel`, `web/pages/Booking`, `web/pages/Cancel` |
| E-04 Running the service | F-04.01 settings and configuration, F-04.02 administration by database, F-04.03 failure and every page | `server/config`, `server/settings`, scripts, error handling, headers, health |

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
| 2 | [DR-02](decisions/DR-02-application-shape.md) | Shape of the application | React rendered on the server, native forms, hydrated in the browser |
| 3 | [DR-03](decisions/DR-03-data-access.md) | Data access and migrations | `pg` + hand-written SQL + node-pg-migrate SQL files |
| 4 | [DR-04](decisions/DR-04-server-framework.md) | Server framework | Express 5 |
| 5 | [DR-05](decisions/DR-05-sessions-and-passwords.md) | Sessions and passwords | server session in PostgreSQL (`express-session` + `connect-pg-simple`), argon2id |
| 6 | [DR-06](decisions/DR-06-booking-concurrency.md) | Booking under concurrent requests | seminar row lock in one transaction + partial unique index |
| 7 | [DR-07](decisions/DR-07-confirmation-mail.md) | Sending the confirmation mail | in the request after commit, nodemailer SMTP, raw message, no retry |
| 8 | [DR-08](decisions/DR-08-settings-and-administration.md) | Settings, reference data, administration | settings table read per request; SQL administration; reference-data script |
| 9 | [DR-09](decisions/DR-09-dates-and-time-zone.md) | Dates and the site time zone | Luxon in one module, one application clock |
| 10 | [DR-10](decisions/DR-10-sign-in-attempt-limit.md) | Sign-in limit beyond the account lock | `rate-limiter-flexible` on PostgreSQL, failures per client address |
| 11 | [DR-11](decisions/DR-11-addresses.md) | Addresses | legacy's addresses and reading rules |
| 12 | [DR-12](decisions/DR-12-test-data-setup.md) | Test data setup on the new application | legacy's sample data + test-only routes behind a switch |
| 13 | [DR-13](decisions/DR-13-styling.md) | The one styling approach | Pico CSS classless, unmodified |

Not decisions (fixed by the constraints): the language, React, Node, PostgreSQL, Playwright for the parity suite,
GitHub Actions.

## 4. Parts and boundaries

One repository, npm workspaces, Node 26 (pinned in `.nvmrc`), TypeScript in strict mode everywhere.

```
apps/
  server/            Express 5 application (the only process)
    src/
      config/        reads and validates the environment once at start (the only reader of process.env)
      db/            pg pool, type parsers, withTransaction, one repository module per table the application owns
                     (accounts, seminars, signups, settings; the session and limiter tables belong to their libraries)
      time/          Luxon wrapper and the application clock (the only importer of Luxon)
      settings/      per-request settings load
      auth/          sign-in, lock rule, address limiter, sign-out, session setup, password hashing
      seminars/      list
      booking/       booking page and the booking transaction
      mail/          compose the confirmation, send it, relay health
      cancel/        cancel page, token generation and lookup
      http/          slash normaliser, headers, request log, cross-site check, render helper, error handler,
                     not-found, health, static files
      testSupport/   test-only routes (mounted only when switched on)
    scripts/         migrate, reference-data, sample-data, set-password
    migrations/      .sql files (node-pg-migrate)
    test/            unit and integration tests (vitest)
  web/               React components shared by server rendering and browser hydration
    src/
      Document.tsx   the whole <html> document: head, header (signed-in box), main, footer
      pages/         SignIn, List, Booking, Cancel, ServerError, NotFound
      client.tsx     the browser entry: hydrateRoot(document, …) from the embedded props
    vite.config.ts   builds client.tsx and links the stylesheet
e2e/                 Playwright parity suite: specs/, drivers/legacy, drivers/new, pending/, lint/, targets.json
ci/                  scripts the pipeline runs (comparison, red-main, culprit search, tiers)
docs/                this document, decisions, requirements views, records the run produces
```

Boundaries:
- **Only `apps/server` talks to PostgreSQL, the mail relay and the environment.** The browser receives HTML, one
  script and one stylesheet; it calls no API.
- **`apps/web` holds no data access and no rules.** Its components take props and render; the same props are
  rendered on the server and hydrated in the browser (DR-02).
- **Inside the server, each route handler** reads the request, calls one feature function (`signIn`, `book`,
  `openCancel`, `confirmCancel`, `listSeminars`), and renders a page with the result. Rules live in the feature
  functions; SQL lives in `db/`; time lives in `time/`; mail lives in `mail/`.
- **The e2e suite** sees each application only through a browser and the mail catcher (and, on the new application,
  the test-only routes for setup).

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
| `sign_in_limits` | `key varchar(255) primary key`, `points integer not null default 0`, `expire bigint` (the library's layout, spike S2) | created by migration, not by the library |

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

Addresses are legacy's (DR-11). Before routing, repeated slashes in the path are collapsed, so `//cancel.php` is
`/cancel.php`. A number is read from the request as legacy reads it: from a cookie of that name, else the submitted
form, else the address; its leading digits are the number (`8abc` is 8; no digits is 0).

| Method and address | Sign-in | What it does | Stories |
|---|---|---|---|
| `GET /`, `GET /index.php` | no | the list of seminars from today in the site zone, by date then title (byte order) | F-02.01 |
| `GET /login.php?next=` | no | the sign-in form carrying the destination | S-01.01.10 |
| `POST /login.php` | no | a sign-in attempt; success: `302` to the destination; failure: the form again with the one message | S-01.01.01-08, S-01.01.11 |
| `GET /logout.php` | no | signs out and `302` to the list, as legacy (no cross-site protection, S-01.02.01) | S-01.02.01 |
| `GET /signup.php?id=` | yes | the booking page for the seminar, or closed message, or `302` to the list for an unknown seminar | S-03.01.01-04 |
| `POST /signup.php` (id in the form body) | yes | a booking attempt; the response is the result page itself (no redirect) | S-03.01.05-13, F-03.02 |
| `GET /cancel.php?id=<token>` | no | the cancel question, or the not-found message | S-03.03.01, .03 |
| `POST /cancel.php` (token in the form body) | no | cancels; the response is the result page itself; the token is read like legacy's booking number (cookie, form, address), see A11 | S-03.03.02-06 |
| `GET /health` | no | `200` or `503` with a one-line JSON body naming each check | QR-21, A20 |
| `/assets/…`, `/favicon.ico` | no | the client script, the stylesheet and the site icon, cacheable | QR-23, A30 |
| `/__test/…` | no | test-only setup routes, only when `TEST_ROUTES=on` (DR-12) | QR-16, A16 |
| anything else | no | `404` with a not-found page in the site's layout | S-04.03.10 |

The booking and cancel forms post the identifier in the body, not the address, as legacy's do; that is why a
booking submitted after the session has ended loses the seminar (S-01.03.03, B-07 kept).

Wording, field labels, headings and titles are legacy's, word for word, as the stories quote them (A25).

### 6.2 The confirmation mail

Sent to the account's email address once per accepted booking, after the booking is committed. It is composed as a
raw message with exactly legacy's header set (To, Subject, From, Content-Type `text/plain; charset=utf-8`), legacy's
body text with CR LF line endings, and the cancel link `<site address>/cancel.php?id=<token>`. The site address is
used as configured; legacy's shipped value ends in `/`, which yields legacy's double slash (B-15 kept). It is handed
to nodemailer as a raw message with an explicit envelope (DR-07; spike S3).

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
| `SIGNIN_ADDRESS_LIMIT`, `SIGNIN_ADDRESS_WINDOW_MINUTES`, `SIGNIN_ADDRESS_BLOCK_MINUTES` | DR-10's figures | the per-address limit |
| `TRUST_PROXY` | unset (off) | a hop count or a list of proxy addresses when a proxy is in front; `true` is refused at start (A4, A15) |
| `DEBUG` | `false` | shows the database error text before the "not available" sentence (S-04.01.09) |
| `TEST_ROUTES` | unset (off) | `on` mounts the test-only routes (A16) |
| `PORT` | 3000 | listening port |
| `ALLOW_SAMPLE_DATA` | unset (never in `.env.example`) | `yes` lets the sample-data script empty and reload the tables (read by the configuration module, used only by that script) |

### 6.4 Test-only routes (when `TEST_ROUTES=on`)

Write-only JSON routes under `/__test/`; each refuses any name, email or title that does not start with `sem-1-`;
none returns a page, a mail or the content of a record (DR-12). The set is fixed in stage 7 as specs need it; each
route is listed in `apps/server/src/testSupport/README.md`. Expected: create an account, create a seminar dated
relative to the server's today, create a booking without mail, move a seminar's date.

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
| Guessing passwords | legacy's account lock kept; a per-address limit on failures added | A3, A4 |
| Session fixation and replay | new session id at sign-in; server-side destroy at sign-out | A5 |
| Session cookie | `HttpOnly`, `SameSite=Lax`, `Secure` on an https site address, no expiry | A6 |
| Open redirect after sign-in (B-01) | only in-application paths are followed | A7 |
| Cross-site actions (B-06, B-16) | `Origin` and `Sec-Fetch-Site` checks on every form post; sign-out stays an unprotected link as in legacy | A8 |
| Cancelling other people's bookings (B-08) | unguessable token, only its hash stored; no referrer from the cancel page | A11 |
| Secrets | required at start, never in the repository | A15 |
| Test-only routes | off unless exactly `on` | A16 |
| Links | from the configured site address only | A17 |
| Headers (B-20) | CSP, no framing, no sniffing, no version banner, on every response | A18 |
| Logs | no password, session id, token, query string or dietary note | A19 |
| Internal files (B-21) | the application serves only its pages, `/health`, and `/assets` | A18, 6.1 |
| Mail transport | STARTTLS when offered, refusal when required and not offered, authentication when configured | A24 |

The residual risks are listed in section 12.

## 9. Build, CI and local run

**Local run.** `docker-compose -f compose.dev.yml up -d` starts PostgreSQL 17 and Mailpit. Then:
- `npm ci`, then `npm run migrate`, `npm run reference-data`, and optionally `npm run sample-data`;
- `npm run dev` starts the server with the client build in watch mode;
- `npm test` runs unit and integration tests;
- `npm run e2e:new` runs the suite against the new application.

The README gives the commands and the seeded sign-in (`anna.berg@example.org`).

**CI** (GitHub Actions, built in stage 6 with the `ci-pipeline` skill and the brief's "CI cost" and "CI tiers" rules):
- `backend`: type-check, lint, unit and integration tests with PostgreSQL and Mailpit service containers.
- `frontend`: type-check, build the client, render tests of the components.
- `lint`: ESLint with the project rules (A32-A36), the spec lint with its fixture test.
- `e2e-new`: the new application started in the job (built, migrated, sample data loaded, `TEST_ROUTES=on`, the
  E2E sign-in limit), the suite in shards; starts at once beside the cheap jobs.
- `e2e-legacy`: `schraj/seminars-legacy-env@v1` starts legacy; the specs that the rules select run serially (one
  writer); starts only after `backend`, `frontend` and `lint` pass.
- `parity`: compares the two reports against the exceptions file; fails on zero tests or on any legacy shard that did
  not succeed.
- The evidence gate, the design-change check (stage 9), the hourly schedule on `main`, and the red-main alarm.

## 10. Test strategy, and what parity cannot cover

| Level | Tool | Holds |
|---|---|---|
| Unit | vitest | pure rules: lock arithmetic, closing instant, date formats, note cut, number reading, destination check, token hashing, mail composition |
| Integration | vitest + supertest against the Express app with real PostgreSQL and Mailpit or `smtp-server` | routes, transactions, concurrency, headers, logs, health, failures, configuration, scripts |
| Lint | ESLint rules and a custom spec lint | where code may live and what it may call (A32-A36); spec and driver rules |
| Parity E2E | Playwright, one spec file per feature, drivers per application | every story's acceptance criteria on both applications |
| New-only E2E | Playwright | page titles and headings (QR-12), no failed stylesheet or image (QR-23), one header check (QR-20), hydration without console errors |

Test titles carry the ids they hold (`[A9]`, `[QR-09]`, `[S-03.01.08]`).

What parity cannot cover, and what holds it instead:
- **Races** (QR-09, QR-10, S-03.01.12, second and third AC): integration tests with concurrent requests. The class of the B-10
  fix is open (#137): proposed `unobservable-fix`, because legacy showed it once but no spec can show it reliably
  without retries; the reviewer decides in stage 9.
- **Failures of the database or the mail relay** (QR-05, QR-06, QR-07, QR-21): legacy's database and relay cannot be
  stopped from its pages. Integration tests only; the difference in status for other failures is listed.
- **Settings and administration by SQL** (F-04.01, F-04.02): specs may not change legacy's settings or seeded data.
  Integration tests on the new application, and the walkthrough C comparison in the user guide draft.
- **Idle expiry of a sign-in** (QR-11) and **clock-change closing** (S-03.01.06): no spec can wait 24 minutes or reach
  a clock-change day. Unit and integration tests with the clock or the stored expiry moved; `one-side-only` where a
  spec would be needed.
- **Headers, cookie flags, logs, hashing, reference data** (QR-08, QR-14 to QR-20, QR-22): legacy has none of them.
  Integration tests; the user-visible ones are listed as differences.
- **Raw mail headers and envelope** (S-03.02.05): the parity mail spec compares what a reader sees and the header set;
  the envelope sender difference is a regression listed with the recommendation to keep it (#139).

## 11. Fit with the organization's standards

None are given. The design uses the conventional Node choices for each job (Express, `pg`, nodemailer, Vite,
vitest, Playwright, ESLint). Nothing here would block adopting a standard later.

## 12. Risks, each with what would show it early

| Risk | Early sign |
|---|---|
| Server and client render differ (hydration mismatch), for example on dates or the signed-in box | the scaffold's smoke spec fails on any console error; spike S1 |
| `argon2` native module fails to install on a runner or a Mac | the scaffold's first CI run and first local `npm ci` |
| nodemailer adds or changes headers on a raw message, or the relay refuses raw UTF-8 subjects | spike S3; the parity mail spec |
| The per-address limit trips the E2E suite, or the E2E figure leaks into a default | E2E failures with the sign-in message; the QR-18 test asserts the defaults |
| Parity specs on legacy interfere through shared seeded data | a spec passes alone and fails in the suite; the legacy job runs serially on a fresh instance (#134) |
| Seminar lock contention under heavy booking | lock-timeout error pages in the log; the concurrent integration test's timing |
| The two-address test of the limiter cannot run on the runner | spike S2 |
| A database restart stops the process (an unhandled pool error) | an integration test restarts the database under the running app |
| Staff behind one shared address are blocked by one person's failures | the blocked-address log line (A4); the README gives the SQL that clears an address |
| Behind a TLS-terminating proxy without trusted proxies, the `Secure` cookie is never set | the start-up warning (A6) |
| Settings read per request become slow | request duration in the log; one indexed read per request |
| A newcomer adds SQL, time or environment reads outside their module | the lint rules (A32-A36) fail |

## 13. Spikes

Built before approval on `spike/…` branches that are never merged; results are recorded here when they arrive.

| Spike | Question | Effort limit | What each result changes |
|---|---|---|---|
| S1 `spike/ssr-hydrate` | Can Express render the whole document with React, embed props as JSON, and hydrate it from one same-origin script under a CSP with `script-src 'self'` and `style-src 'self'`, with native forms untouched and Pico linked? | 90 min | yes: DR-02 and DR-13 as written. No: hydrate a root element inside `body` and add the few layout rules Pico needs, recorded in DR-13 |
| S2 `spike/address-limit` | Do 127.0.0.1 and ::1 give two client addresses on the runner? What table does `RateLimiterPostgres` expect? How is a store failure told from a block? | 90 min | yes: QR-14's test as written in DR-10. No: a second listener on another loopback address, or a test-only key function |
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
  inline scripts, so pages use `renderToString`. DR-02 and DR-13 stand.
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
| B-10 two active bookings for one person (A9) | corrupts data | open, #137 (answer-soon); stage 7 measures a legacy pin first |
| B-14 half a character stored (A13) | corrupts data; the note is never shown, so only the code establishes it | `unobservable-fix` |
| B-19 cut-off page with status 200 (A22) | a member cannot tell that nothing was done; legacy's pages reach it only through files B-21 removes | `unobservable-fix` |
| B-20 security headers (A18), cookie flags (A6) | floor; the cookie flags are part of the QR-24 fix | `approved-change` (headers), `unobservable-fix` (flags); the version banner is an internal no user reads and is not listed |
| B-21 internal files served (section 6.1) | exposes the schema and the database path | `legacy-bug` |
| Control characters in the sender setting (A29) | the setting could add mail headers | `unobservable-fix` |

Not fixes, listed as regressions with a recommendation: the administrator's SQL (the seminar date column, timestamps
instead of epoch numbers, `password_hash` set by the password script, empty text instead of `NULL` for optional
columns; #138), the mail envelope sender (#139).

Kept although it looks wrong (the defects rule; #140): B-06 for sign-out, B-07, B-09, B-11, B-12 (as a failure),
B-13, B-15, B-17, B-18, B-22, inactive accounts signing in (Q-01), the account lock's re-lock behaviour (D-01, Q-02).

## 15. Assumptions, each linked to its question item

| Assumption | Item |
|---|---|
| "React in front" is met by React rendered on the server and hydrated in the browser | #136 (answer-soon) |
| The B-10 fix is classed `unobservable-fix` (proposed; open) | #137 |
| Seminar dates are real dates; malformed SQL inserts are refused | #138 |
| The mail envelope sender is the configured sender; an empty sender gives a null envelope | #139 |
| Which legacy defects are fixed and which kept | #140 |
| Parity specs on legacy use seeded accounts and seminars | #134 (answer-soon) |
| Walkthrough data is written to legacy's database from inside its container | #133 |
| The cancel link uses an unguessable token with no sign-in | Q-13 #15 |
| Sign-in is also limited per client address | Q-04 #6 |
| A sign-in lasts the idle period set in DR-05 and ends when the browser closes | Q-06 #8 |
| No waiting list; the switch keeps legacy's failing outcome | Q-09 #11 |
| Inactive accounts sign in | Q-01 #3 |
| Administration stays in the database | Q-15 #17 |
| Reference data is a separate script from sample data | Q-14 #16 |
| The count of wrong passwords is not cleared when a lock ends | Q-02 #4 |
| Closed and full seminars keep their "Sign up" link | Q-07 #9 |
| Same-day seminars are ordered by title | Q-08 #10 |
| Past bookings stay cancellable | Q-11 #13 |

## 16. Numbered statements

Each statement says what is protected and the conditions a reviewer needs in order to attack it. "Check" names the
kind of test that will hold it; the trace names the tests. **[commitment]** marks what the operator approves.

### Access and identity

- **A1 [commitment] Booking needs a signed-in session; nothing else does.** A request to the booking page or a booking
  submission without a valid session is answered, before anything about the seminar is read, with a redirect to
  sign-in. For a page request, the destination is that booking page. A submission is not processed. In both cases the destination is the address that was requested, as legacy builds
  it; the booking form posts to an address without the seminar number, so after signing in a member whose session
  ended lands on the list, as in legacy (S-01.03.03). The list, sign-in, sign-out, the cancel page and
  health need no session. Check: integration, parity.
- **A2 [commitment] A sign-in succeeds only when all of these hold.** The address is not blocked (A4). The email,
  trimmed of the characters legacy trims (space, tab, line feed, carriage return, NUL, vertical tab) and with ASCII
  letters lower-cased as legacy does, matches an account's email: an exact match is preferred, and only when there is
  none is a match without regard to ASCII case used; where several match, the lowest id is used. That account is not
  locked (A3). The password verifies against the stored hash exactly as typed; a stored value that is not a readable
  hash is a failed attempt. Every other outcome leaves the session as it was and answers with the same status, the
  same page and the same message, with the email shown as trimmed and lower-cased above and the password empty. Every
  failure of an address that is not blocked takes one password verification, whether the email exists or the account
  is locked, so the time taken reveals neither; a refusal for a blocked address (A4) takes none, whatever the email.
  A success clears the account's count and records the time of sign-in. Check: unit, integration, parity.
- **A3 [commitment] The account lock is legacy's, and holds under concurrent attempts.** Each wrong password for an
  existing, unlocked account adds one to its count and records the time. When the count reaches the configured
  maximum, the account is locked until the configured number of minutes after that last wrong password. While it is
  locked, attempts are refused whatever the password (the timing of A2 still applies), are not counted, and do not
  move the time. The count is not cleared when the lock ends, so one more wrong password locks it again. Only a
  successful sign-in, or an administrator, clears it. Attempts on one account are decided one at a time: an attempt
  reads the count, verifies and records its outcome before the next attempt on that account reads the count, so a
  burst of simultaneous attempts cannot try more passwords than the maximum allows. Figures: configuration
  (S-04.01.07). Check: unit, integration, parity.
- **A4 [commitment] Failed sign-ins are limited per client address, also under concurrent attempts.** Every attempt
  takes one unit of the client address's allowance before any password is verified, and gets it back if it succeeds;
  so every failed attempt (unknown email, wrong password, locked account, empty fields, unreadable hash) counts and a
  success does not, and simultaneous attempts cannot exceed the allowance. Once the allowance is used within the
  window, the address's attempts are refused for the block period without any password being checked or any account
  count changing, the refusal looks exactly like any failed attempt (A2), and one log line records that the address
  was blocked (without the email). An IPv4 client is counted by its address, an IPv6 client by its /64 network. The
  client address is the connection's address unless proxies are configured as trusted, by hop count or by their
  addresses only; a setting that would trust any forwarded address is refused at start. Figures: DR-10. Check: unit,
  integration.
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
  scheme and no `:` before its first `/`; and in both cases contains no control character. Any other destination goes
  to the list (B-01 and B-02 fixed). Legacy's other outcomes are kept: an empty destination redirects to the empty
  address, and a destination sent as a list redirects to `Array`. Check: unit, integration, parity.
- **A8 [commitment] Another site cannot sign a member in, book or cancel for them.** A form submission (sign-in,
  booking, cancel) is refused with no effect when it carries an `Origin` header that is not exactly the origin of the
  configured site address (`null` included), or a `Sec-Fetch-Site` header of `cross-site` or `same-site`. A refusal is
  answered with status 403 and the complete error page of A22. A submission with neither header (an old browser) is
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
  member must have no active booking on it (A9's message). The number of active bookings must not already exceed the
  capacity, so capacity + 1 places can be taken (B-09 kept). When the seminar is over capacity and
  `waitlist_enabled` is "1", nothing is stored, no mail is sent, and the error page of A22 is shown. A wait for the
  lock longer than DR-06's figure ends in the error page of A22. Every exit ends the transaction. Check: unit,
  integration, parity.
- **A11 [commitment] Only the holder of a booking's link can see or cancel it.** Each booking gets a random token of
  the size set in DR-01, drawn when it is stored. Only a one-way hash of the token is stored; the clear token is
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
  limit, test routes, mail without TLS for the local mail catcher, permission to empty and reload the sample data) are
  set only in the E2E and development configurations (the CI jobs, the local end-to-end run and the local development
  compose file), never in the example configuration a live install copies. Check: integration, lint.
- **A16 [commitment] Test-only routes are off unless switched on.** The test-only routes exist only when their setting
  is exactly `on`. Otherwise their paths answer exactly as any unknown path. Only the E2E configurations of A15 switch
  them on. When on, they refuse any record without the run's prefix, and they keep every header and check of A8 and A18.
  Check: integration, lint.
- **A17 [commitment] Links come from the configured site address only.** Every absolute link the application writes,
  including the cancel link in the mail, is built from the configured site address and never from any request header
  (`Host`, `X-Forwarded-Host`, `Origin`). Check: integration.
- **A18 [commitment] Every response carries the security headers.** Every response, including pages, redirects, error
  and not-found pages, static files, health and test routes, carries a content security policy that allows only
  same-origin scripts, styles, images, forms and connections, forbids framing, objects and base changes, and allows no
  inline script or style. It also carries a framing ban and `X-Content-Type-Options: nosniff`, and no header naming
  server software or versions (B-20). Pages are marked not to be stored (`no-store, no-cache`); assets may be cached. Check:
  integration, E2E.
- **A19 [commitment] The log never holds secrets or personal notes.** The application writes one line per request
  (method, path without its query string, status, duration) and one per error, including a mail that could not be
  sent, to standard output. No line contains a password, a session identifier or cookie, a cancel token, a query
  string or a dietary note. Beyond the records the pages create, the application keeps only session rows (until the
  session ends) and failed-sign-in counts per client address (until their window ends). Check: integration.

### Availability and failure

- **A20 [commitment] Health tells the truth.** `/health` answers 503 when PostgreSQL does not answer a query, or when
  the mail relay cannot be reached (and authenticated, when credentials are configured), and 200 when both can. The
  relay result may be reused for at most the time set in DR-07. Check: integration.
- **A21 [commitment] Database unavailable.** When PostgreSQL cannot be reached during a page request, the response
  is only the sentence `Database not available. Please try again later.` (with the error text before it when the debug
  setting is on), status 200 as legacy's, and nothing else of the page. Check: integration.
- **A22 [commitment] Any other failure gives an error status and a complete page.** An unexpected failure answers
  with status 500 and a complete page in the site's layout saying the request could not be completed. No partial
  booking or cancellation is kept (B-19 fixed). Check: integration.
- **A23 [commitment] A mail failure does not undo a booking.** The confirmation is sent once, after the booking is
  committed. If sending fails or times out (timeouts: DR-07), the booking stands, the failure is logged, the member
  sees the same confirmation page, and nothing is retried. Check: integration.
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
  - the response to a booking or cancel submission is the result page itself, so a reload re-sends it.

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

### Builder's choices (recorded for newcomers; not commitments)

- **A31 Pages are rendered by the server and hydrated, never driven, by the browser.** The browser script hydrates
  the page it was sent. It makes no request of its own, intercepts no form, and changes no address. Check: lint, E2E.
- **A32 Every database query is parameterised and goes through one data-access layer.** Outside migrations and the
  scripts, nothing else issues a query; no query is built by joining strings. Check: lint.
- **A33 Every write of more than one statement runs in one transaction that is always ended, through one shared way
  of opening it.** Check: lint, review.
- **A34 Time comes from one place.** One part of the server reads the clock and does date arithmetic; no other part
  uses local-time date methods. Check: lint.
- **A35 Configuration is read in one place.** One part of the server reads the environment; the scripts use it too.
  Check: lint.
- **A36 One way per problem.** Pages are rendered one way, errors are handled in one place, and request values are read
  one way (the cookie-form-address order and leading digits where legacy uses them). Check: review, lint where
  possible.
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

- **Access:** A1, A2, A3, A4, A5, A6, A7, A8; DR-01 (token), DR-05 (server sessions), DR-10 (per-address limit).
- **Data:** A9, A10, A11, A12, A13, A14; DR-06 (lock and index); DR-03 (no foreign keys that would block the
  administrator's removals).
- **Secrets and exposure:** A15, A16, A17, A18, A19.
- **Availability:** A20, A21, A22, A23, A24.
- **What a user sees:** A25, A26, A27, A28, A29, A30; DR-02 (pages and forms behave as legacy's); DR-11 (legacy's
  addresses); DR-13 (one stylesheet, the new look).

## Change log

- Created in the design pull request.
