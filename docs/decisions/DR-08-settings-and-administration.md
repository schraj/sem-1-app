# DR-08: Settings, reference data and administration

Status: proposed, in the design pull request; not yet reviewed by the operator.

Chosen alternative: a (amended: waiting-list switch kept; passwords set with a prompting script).

## Decision

The site settings live in a `settings` table, read on every request and changed by SQL as in legacy. Everything legacy keeps in `config.php`, plus secrets, comes from environment variables that are checked at start. Seminars and accounts are added by SQL as documented in the README. A reference-data script creates the settings rows and nothing else.

## Summary

- **Chosen:**
  - Table `settings(name, value)` holds `site_name`, `contact_email`, `mail_from`, `timezone` and `waitlist_enabled`.
  - It is read on every request, so a change shows on the next page without a restart (S-04.01.01–03, S-04.02.04).
  - Environment variables hold limits, the site address, SMTP and secrets. The application refuses to start without the secrets (QR-18).
  - `waitlist_enabled` is kept. With it set to "1", a booking on a full seminar fails as in legacy: nothing is stored and no mail is sent. The failure is shown as the error page (QR-07).
  - A separate test-data script loads legacy's sample people and seminars.
- **What it costs:**
  - The README carries the SQL an administrator uses.
  - Passwords need the prompting script (DR-05).
  - Unlocking an account by SQL does not clear the per-address limit (DR-10). This is listed with QR-14.
- **Rejected:**
  - (b) environment variables only: a setting would then change only after a restart, which loses legacy's "next page load". QR-19's script would also not exist.
  - (c) an administrator command-line tool: a feature no story asks for.
- **Revisit if** the owner wants administration pages (Q-15).

## Read first in the briefing

§1 "People" (administrator); §2 Walkthrough C; §4 (questions on administration).

## Appendix A: the alternatives

Each alternative was written by a separate subagent that saw none of the others. They are reproduced as written; where the record's decision differs from the alternative's text, the decision and Appendix C govern.

### DR-08 alternative a: As legacy, a settings table changed by SQL, everything else by SQL and environment

#### What it is
- **Settings table** in PostgreSQL: `settings(name text primary key, value text not null)`, created by a schema migration
  (the same migration tool the rest of the schema uses). Four rows matter: `site_name`, `contact_email`, `mail_from`,
  `timezone`. The waiting-list switch is not carried over (D-03, Q-09: build no waiting list, behave as with it off);
  a `waitlist_enabled` row, if present, is ignored like any other unknown name (S-04.02.04).
- **Read on every request**: one `SELECT name, value FROM settings` per request (server middleware puts the result on
  the request context; the mail sender reads `mail_from` again when it sends). No cache, so a change applies on the next
  page load without a restart (S-04.01.01, S-04.02.04, S-04.01.03). Missing row: empty string, `timezone` falls back to
  `Europe/London` (S-04.01.04). An unknown zone name falls back to UTC, legacy's observed default in its container.
- **Changing a setting** = `UPDATE settings SET value = '...' WHERE name = '...';` run with `psql`; the README gives the
  command, as legacy's README does. No page, no second role, no audit (Q-15 "keep", Q-16 "no log").
- **Environment/file configuration** for everything legacy keeps in `config.php`, validated at start with a schema
  library (e.g. `zod` over `process.env`): `DATABASE_URL`, `SESSION_SECRET` (required, no default: QR-18), `SITE_URL`
  (cancel link base, never the Host header: S-04.01.06, QR-17), `MAX_LOGIN_ATTEMPTS`=5, `LOCKOUT_MINUTES`=15
  (S-04.01.07), `SIGNUP_CLOSE_HOUR`=17 (S-04.01.08), `DEBUG`=false (S-04.01.09), `SMTP_HOST/PORT/USER/PASSWORD` and
  TLS mode (QR-15), `TEST_ROUTES`=off (QR-16). A checked-in `.env.example` documents them; local-only defaults live in
  the dev compose file, not in code.
- **Seminars and accounts added by SQL**, documented in the README with copy-paste statements (S-04.02.01..03, .05,
  .07). Passwords must be hashed (QR-22): the documented insert uses PostgreSQL's `pgcrypto`
  (`crypt('pw', gen_salt('bf', 12))`), which the server verifies with `bcryptjs`/`bcrypt` (same `$2a$` format). The
  extension is enabled by a migration. Bookings are read with a documented `SELECT` (S-04.02.07).
- **Reference-data script** (`npm run db:reference`): runs migrations, then
  `INSERT ... ON CONFLICT (name) DO NOTHING` of the four settings with the shipped values (S-04.03.09) or values passed
  as environment variables (Q-14, either answer). It never inserts accounts, seminars or bookings (QR-19) and never
  overwrites a changed value. A **separate test-data script** (`npm run db:sample`, refuses unless `NODE_ENV` is not
  production / an explicit flag) wipes and loads the sample people, seminars and bookings like legacy's reset
  (S-04.03.08, .09); E2E and local runs use it, plus the test-only routes.

#### How it meets the requirements
- Serves S-04.01.01..04, .06..10, S-04.02.01..07, S-04.03.08/.09 as legacy has them; QR-01 (one zone), QR-16..19.
- Q-14: answered both ways by env-supplied values at install. Q-15: assumes "keep maintenance by database".
- Strains: S-04.01.05 (switch dropped; observable only if an admin sets it to 1, which then breaks booking: list as a
  difference under D-03/Q-09). S-04.02.03 "password stored as typed": replaced by a hashed insert (QR-22 fix); an
  administrator must use the documented statement. S-04.01.10 "no dependency to install": now Node + PostgreSQL.
- Unknown-zone fallback (S-04.01.04 inferred) is UTC, not "the server's zone"; pinned by a unit test.

#### Costs
- Build: small. One migration, one settings repository function, one middleware, one env schema, two scripts, README
  section. About a day including tests.
- Run: one indexed query of four rows per request; negligible.
- Test: unit tests for defaults/fallbacks; integration tests that a settings `UPDATE` shows on the next request, that
  the reference script on an empty DB creates zero accounts (QR-19), that start without `SESSION_SECRET` fails (QR-18).
  E2E: parity specs read site name/contact/sender from pages and mail as users; they never change settings on legacy
  (seeded data rule), so the settings-change story is held by integration tests, not parity. CI adds seconds.
- Learn: very low; a newcomer reads one table, one env file, and README SQL.

#### Risks (and early signal)
- Administrators err in raw SQL (bad date text, mixed-case email, plain-text password). Signal: an account that cannot
  sign in; the README statements and a `CHECK` on date type reduce it (dates become `date` columns).
- pgcrypto bcrypt and the Node verifier disagree on format/cost. Signal: the integration test inserting via the
  documented SQL and signing in through the API.
- Per-request settings query adds latency or fails with the DB down. Signal: health check; failure maps to the
  database-unavailable page (S-04.03.01) anyway.
- Q-15 answered "add administration pages". Signal: the operator's answer; see reversal.

#### Cost of reversing it later
- Moderate and additive: admin pages would add a second role, access rules, forms and tests over the same tables; the
  settings table and scripts stay. Moving settings to env instead would mean dropping the table and the per-request
  read (small). Replacing pgcrypto-based account inserts with a CLI is a README change plus one script.

### DR-08 alternative b: All settings in environment variables, no settings table; seminars and accounts added by SQL

#### What it is
- **No `settings` table.** Legacy's five database settings and its file settings become one set of environment
  variables, read once at process start by a single module `server/src/config.ts`, validated with **zod** and
  exported as a frozen, typed object. Nothing else in the code reads `process.env`.
  - From the settings table: `SITE_NAME`, `CONTACT_EMAIL`, `MAIL_FROM`, `SITE_TIMEZONE` (default `Europe/London`,
    checked against `Intl.supportedValuesOf('timeZone')`), `WAITLIST_ENABLED` (accepted, ignored; see Q-09).
  - From the legacy file: `SITE_URL`, `MAX_LOGIN_ATTEMPTS` (5), `LOCKOUT_MINUTES` (15), `SIGNUP_CLOSE_HOUR` (17),
    `DATABASE_URL`, plus the new `SMTP_*`, `SESSION_SECRET`, `ENABLE_TEST_ROUTES` (default off).
  - Local runs load a committed `.env.example` copied to an uncommitted `.env` via Node's `--env-file`; CI sets the
    variables in the workflow; no `dotenv` dependency. Defaults in code exist only for values that are not secrets and
    not unsafe (QR-18); `SESSION_SECRET`, `DATABASE_URL`, `SITE_URL` have no default and the process refuses to start.
- **Reference data:** there is none in the database, so the "reference-data script" is the documented list of
  variables in `.env.example`/README; no SQL script creates settings. A separate `db/seed-test-data.sql` (test copies
  and CI only) loads the sample accounts, seminars and bookings.
- **Administration stays in the database (Q-15 "keep"):** the README gives copy-paste SQL for adding/changing/removing a
  seminar, adding an account, clearing a lockout (`UPDATE accounts SET failed_logins = 0 …`) and listing bookings
  with dietary notes, run with `psql`. Because passwords are hashed (QR-22), adding an account uses PostgreSQL's
  **pgcrypto**: `INSERT … password_hash = crypt('…', gen_salt('bf', 12))`; the server verifies with **bcryptjs**
  (bcrypt `$2a$` hashes from pgcrypto are compatible). The migration enables the `pgcrypto` extension.
- Changing a setting means editing the environment and restarting the Node process.

#### How it meets the requirements
- Serves S-04.01.06/QR-17 (cancel link only from `SITE_URL`), S-04.01.07, S-04.01.08, S-04.01.09 (a `DEBUG` variable,
  or dropped since the new database error page is fixed text), S-04.01.10 (one place for per-environment values),
  QR-16 (`ENABLE_TEST_ROUTES` absent = off), QR-18 (startup refuses without secrets), QR-15 (SMTP TLS/auth settings).
- **Q-14** answered as "live values are supplied at install": a live copy is given its site name, contact and sender
  as variables; it never runs the sample-data script. **QR-19** holds trivially: no reference-data script exists that
  could create accounts; the integration test becomes "the migrations alone create no rows in `accounts`, `seminars`,
  `bookings`" plus "the test-data script is never invoked by start-up or migrations".
- S-04.01.01–04 (site name, contact, sender, time zone shown on every page / in mail) are met in what a member sees.
- **Strains:** S-04.02.04 ("change … without touching the files", "applies from the next page load without a
  restart") is not kept: a change needs a restart. S-04.01.01/.02 "missing value gives empty text" becomes a
  configuration choice: empty variable = empty text (kept) or rejected at start (an `approved-change` would be needed;
  this alternative keeps empty = empty). S-04.01.05/D-03: the waiting-list branch is not reproduced (per Q-09/D-03).
  S-04.02.03 "password stored as typed" changes to "typed into a `crypt()` call" (QR-22, `unobservable-fix`).
  These administrator-side differences go into `docs/differences.md`; no parity spec can observe them, because legacy
  has no page for them.

#### Costs
- **Build:** small; one config module (~60 lines), no settings repository, no per-request settings query, no cache.
  A few lines of README SQL, one migration line for `pgcrypto`.
- **Run:** one fewer query per request. Restart on every settings change.
- **Test:** unit tests of `config.ts` (missing secret refuses; bad time zone; defaults). Integration tests build the app
  with an injected config object, so "missing site name" or "close hour 9" cases need no restart and no DB writes.
  E2E/parity starts the new app once with the sample values (`.env.ci`) matching legacy's seeded settings; no extra CI
  minutes. One integration test inserts an account with the README's `crypt()` SQL and signs in with it, so the
  documented procedure is held by a test.
- **Learn:** conventional (twelve-factor); a newcomer finds every knob in `.env.example` and `config.ts`.

#### Risks, and what shows each early
- **The owner wants non-developers to change the site name/sender live** (Q-14/Q-15 answered otherwise). Shown by the
  answer to Q-14/Q-15 or a `req:question` comment; check at the design gate.
- **pgcrypto bcrypt vs bcryptjs mismatch** (prefix, cost limits). Shown by the integration test above on first run.
- **Parity spec that relies on a runtime setting change** (e.g. a spec flipping the site name). None is expected since
  legacy specs cannot change settings through pages; the spec lint/review at stage 7 would reveal one.
- **Empty values silently shipped** (empty `SITE_NAME` in a live copy). Shown by a startup warning log line and the
  health endpoint's config summary in the walkthrough on the new app.

#### Cost of reversing it later
Moderate-low. Adding a `settings` table later means: one migration creating and filling it from the current variables,
a repository read per request (or a cache), and replacing reads of `config.SITE_NAME` etc. with that repository in the
layout, the mail builder and the date helpers (perhaps 5-8 call sites, since all go through `config.ts`). File-level
settings (URL, limits, secrets) would stay in variables either way. Adding administration pages later is independent
of this choice and would be a new role and feature (Q-15). Reversing pgcrypto-based account creation means only
replacing the README SQL with a CLI or page; stored bcrypt hashes stay valid.

### DR-08 alternative c: settings table plus a small administrator command-line tool

#### What it is
- **Settings live in PostgreSQL**, in a `settings` table (`name` primary key, `value` text) holding the five legacy
  settings (`site_name`, `contact_email`, `mail_from`, `timezone`, `waitlist_enabled`). The server reads them once per
  request (one indexed `SELECT`) so a change applies on the next page load, as legacy does. Unknown names are ignored; a
  missing row gives an empty value, or `Europe/London` for the time zone. The file settings of legacy (site address,
  lockout limits, closing hour, debug) become environment variables read at start-up, validated with `zod`.
- **Reference data** is a migration-adjacent script, `npm run seed:reference`, that inserts the five settings with
  `INSERT ... ON CONFLICT DO NOTHING` (so it never overwrites live values). It creates no accounts, seminars or
  bookings. Live values different from the samples are given as flags or env (`--site-name ...`) on first run, or
  later through the tool below.
- **Test data** is a separate script, `npm run seed:sample`, that loads the twelve sample accounts, eight seminars and
  twelve bookings dated from today in Europe/London (S-04.03.09). It refuses to run unless `NODE_ENV` is not
  `production` and an explicit `ALLOW_SAMPLE_DATA=1` is set; it replaces everything in one transaction (S-04.03.08).
- **An administrator CLI**, `npm run admin -- <command>`, in the server package (`server/src/admin/cli.ts`), built with
  `commander` and reusing the server's own data-access and hashing modules (`argon2` or `bcrypt`, whatever DR on
  passwords picks). Commands, one per legacy database chore:
  `seminar add|update|remove` (S-04.02.01, S-04.02.02), `account add|set-password|remove` (S-04.02.03),
  `account unlock` (S-04.02.05), `account set-active` (S-04.02.06, flag kept but still unread), `setting list|set`
  (S-04.02.04), `bookings list <seminar>` (S-04.02.07, prints name, dietary note, booked/cancelled times).
  It runs where the server runs, with the same `DATABASE_URL`; there is no network surface and no second role.
- Direct SQL through `psql` remains possible and documented; the CLI is the supported path.
- No admin web pages are built.

#### How it meets the requirements
- **Q-14**: answered by splitting reference data from sample data; QR-19 is met and tested (run `seed:reference` on an
  empty database, count zero accounts/seminars/bookings).
- **Q-15**: keeps "no administration pages" (no new role, no new web surface, no new access rules); administration
  stays out of the browser as in legacy. The CLI is needed rather than optional: under QR-22 passwords are hashed, so
  an administrator can no longer add an account or reset a password with a plain `INSERT`/`UPDATE` as the README says.
- **S-04.01.01..05, S-04.02.04**: per-request read keeps "applies on next load without restart" and the missing-row
  behaviours. **S-04.01.05 / Q-09 (waiting list)**: the setting is stored and read; what it does is decided elsewhere.
- **S-04.01.06, S-04.01.07, S-04.01.08**: site address, lockout limits, closing hour as env variables, mirroring
  legacy's file settings. QR-17 (site address from configuration only) and QR-18 (refuse to start without secrets).
- **S-04.02.01 "nothing checks the values"**: the CLI validates dates (YYYY-MM-DD) and capacity; with a `date` column
  this is a stricter path than legacy. That is a difference in administrator behaviour only (no member sees it); it
  must be listed in `docs/differences.md` or kept unvalidated, which is an open choice (strains economy/parity).
- **Strains**: the CLI itself is a feature legacy does not have; per the brief it is a regression item until the owner
  approves it, unless framed as the minimum the QR-22 fix forces (account and password commands only).

#### Costs
- **Build**: about 250-400 lines for the CLI and two seed scripts; one dependency (`commander`). Settings read: a few
  lines plus one middleware.
- **Run**: nothing extra; the CLI runs on demand.
- **Test**: integration tests per CLI command against the test PostgreSQL (seconds, no browser; no CI E2E minutes).
  Parity specs set up data on the new side via the test-only route, not the CLI, so E2E time is unchanged.
- **Learn**: a newcomer reads `npm run admin -- --help`; the commands map one-to-one onto the README's database chores.

#### Risks and early signals
- **Scope creep** (each chore grows flags, then someone asks for pages). Signal: CLI commands without a story id in the
  contract.
- **CLI and server diverge on rules** (e.g. email lower-casing, hashing). Mitigated by importing the same modules;
  signal: an integration test that adds an account via CLI and signs in via HTTP fails.
- **Validation in the CLI changes legacy-observable outcomes** (a malformed date that legacy would show misplaced).
  Signal: a `D-`/difference entry missing in review.
- **Owner rejects a new administrator tool.** Signal: Q-15 answered "database only"; fall back to `account` commands.

#### Cost of reversing it later
Low. Settings table and env split are conventional and stay under any choice. Dropping the CLI deletes one folder and
its tests; replacing it with admin pages would add a role, sessions/permissions and pages, reusing the same data
modules the CLI already calls. Moving settings to env only would mean a migration dropping the table and losing
"change without restart" (S-04.02.04).

## Appendix B: the attack

Written by a subagent that wrote none of the alternatives; it names the requirements it tested each against.

### DR-08 attack: settings, reference data and administration

Read: brief.md; alts DR-08-a, -b, -c; requirements/requirements.md (F-04.01, F-04.02, F-04.03, Q-09, Q-14..Q-16,
B-03, B-05); docs/quality-requirements.md (QR-01, QR-05, QR-08, QR-14..QR-19, QR-22). Legacy source not opened.
Severity: fatal = cannot meet a requirement or constraint; serious = meets it only with uncounted work or risk; minor.

#### Findings that hit all three
- **X1 (serious; S-04.01.01, S-04.01.02, S-04.02.04).** "A change shows on the next page load" is argued for a server
  request, but the front end is React. If the pages are a single-page app (decided in another DR), the site name and
  contact are fetched once and client-side navigation does not reload them; a per-request SELECT on the server does
  not by itself give "next page load". None of the three says how the settings reach the browser or how the AC is tested.
- **X2 (serious; S-04.02.05, QR-14).** Clearing a lockout by resetting the account's failed count "lets the right
  password sign in at once" in legacy. The floor's per-address limiter (QR-14) is a second lock that a DB update does
  not clear. A and B give only the `failed_logins = 0` statement, and C has `account unlock`. None says whether the
  limiter is cleared too or lists this as part of the QR-14 `approved-change`.
- **X3 (minor; S-04.01.03).** A missing `mail_from` "sends with an empty From and the mail system's default sender
  applies". With an SMTP library (e.g. nodemailer) an empty from gives a null envelope sender and no From header. No
  local default sender exists. None of the alternatives counts this difference.
- **X4 (serious; Q-09, S-04.01.05, S-03.01.10, defects rule).** With the switch at "1", legacy cuts off every
  over-capacity booking. A and B drop or ignore the switch, and C leaves it "decided elsewhere". Dropping it is a
  difference that needs a kind. It is not a floor item. A `legacy-bug` pin is impossible because specs may not change
  legacy's seeded settings, so it can only be an `unobservable-fix` (a task is blocked) with the reviewer's agreement,
  or a `req:question` assumption on Q-09. No alternative names the kind or the item.

#### Alternative a: settings table read per request, all administration by SQL
- **a1 (serious; QR-22, QR-08, S-04.02.03).** The README's account insert puts the plain password in a `psql` command
  line (`crypt('pw', …)`). It then lands in shell and psql history and, with statement logging on, in PostgreSQL's log.
  The password is no longer "stored recoverably" in the table, but it is recoverable from the host. Not counted.
- **a2 (serious; B-05, S-04.02.03, defects rule).** Legacy's capital-letter trap is fixed or kept elsewhere, but the
  raw-SQL path still lets an administrator store `Anna.Berg@…` or a duplicate address. A notes the risk and adds a
  `CHECK` only on dates. Whether email is lower-cased and unique in the schema is left open, and the answer changes
  S-04.02.03's ACs.
- **a3 (minor; S-04.02.01).** Changing dates to `date` columns rejects text that legacy accepted and showed misplaced.
  That is an administrator-side difference, and A does not list it.
- **a4 (minor; S-04.03.09, S-04.02.04).** Only four of the five settings are seeded. Legacy's reset always writes five
  and forces the time zone to Europe/London. A's "wipes and loads" sample script does not say whether it rewrites the
  settings, and it does not say it is transactional. S-04.03.08 says a failed reset leaves the old data, so it must be.
- **a5 (minor; own claims).** "Refuses unless `NODE_ENV` is not production / an explicit flag" is contradictory as
  written. The claim that pgcrypto `gen_salt('bf',12)` gives `$2a$` hashes that bcryptjs verifies is correct (both
  truncate at 72 bytes). pgcrypto is a trusted extension from PG 13 on, so the database owner can create it. Claims
  hold otherwise.
- **a6 (minor; S-04.01.04, QR-01).** An unknown zone falls back to fixed UTC rather than the server's default zone. This
  is pinned by a test and fine, but `Intl` throws a RangeError on a bad zone, so every formatter must go through one
  guarded helper. Not costed.

#### Alternative b: all settings in environment variables, no settings table
- **b1 (fatal unless the owner approves; S-04.02.04, S-04.01.01, S-04.01.02, S-04.01.03).** Each of these stories has an
  AC that a change applies on the next page load or the next booking without a restart. With values frozen at start
  this cannot hold. B counts it as an "administrator-side difference", but it is none of the allowed kinds: it is not a
  floor item, not the new look, and not a defect fix. The brief calls that a regression awaiting the owner. Under the
  "preserved" rule (every AC tested on both, or approved) these four stories cannot be preserved.
- **b2 (serious; QR-19).** "Holds trivially: no reference-data script exists." The floor and QR-19 assume a script, and
  QR-19's named test (run it on an empty DB, count no accounts) cannot exist. The QR must be rewritten and re-approved,
  or it is reported "not met". B's substitute test ("migrations create no rows") tests a different thing. Not counted.
- **b3 (serious; S-04.01.04, own claim).** "Checked against `Intl.supportedValuesOf('timeZone')`": that list holds
  canonical IANA names only. Several V8/Node versions omit `UTC`, and aliases such as `Europe/Kiev` are left out. A
  valid zone can be refused. B also does not say whether a failed check refuses to start, which would be a departure:
  legacy silently falls back (S-04.01.04 inferred AC).
- **b4 (serious; S-04.01.01, S-04.01.02, Q-14).** "Empty variable = empty text" is kept on purpose, so a live copy
  can ship with no site name. Q-14 says that is exactly what goes wrong with legacy's schema-only install. The
  proposed signal is a "config summary" on the health endpoint. That is unasked-for scope (economy; QR-21 asks only
  healthy or unhealthy) and exposes configuration on an unauthenticated route.
- **b5 (minor; QR-18, own claim).** Node's `--env-file` fails when the file is missing (`--env-file-if-exists` needs
  Node 22+), so a run with variables set by CI or the shell needs a different start command. "A frozen module that
  only it reads" conflicts with "integration tests inject a config object" unless all consumers take config by
  injection. That rework is not counted.
- **b6 (minor; S-04.01.09, S-04.01.05, economy).** DEBUG is "kept or dropped", which is undecided.
  `WAITLIST_ENABLED` is "accepted, ignored", a variable that does nothing.
- **b7 (serious; QR-22, S-04.02.03).** Same as a1: README `crypt('…')` statements leak passwords to shell and DB logs.

#### Alternative c: settings table plus an administrator CLI
- **c1 (serious, regression until approved; Q-15, economy rule, S-04.02.01..07).** The CLI is a feature legacy does not
  have, and no story asks for it: the stories say "by inserting it into the database". C says it is "needed rather than
  optional" because of QR-22. That claim is wrong: the pgcrypto `crypt()` insert, or a single hash-printing script,
  lets an administrator add an account or reset a password from SQL, so QR-22 does not force nine commands.
- **c2 (serious; S-04.02.01, S-04.02.06, economy).** The CLI validates dates and capacity, which changes "nothing
  checks the values". C leaves this "an open choice". `account set-active` writes a flag that nothing reads. That
  is code with no observable purpose, written to mirror a no-op story.
- **c3 (serious; QR-22, QR-08).** C does not say how `account add` and `set-password` take the password. As an argument
  it is in shell history and in the process list, the same leak as a1 by another route.
- **c4 (minor; own claims).** "Dropping the CLI deletes one folder" is wrong. Once accounts depend on it for hashing,
  removing it needs a replacement path (README SQL or a script). "250-400 lines" excludes the tests for about 12
  commands against PostgreSQL. With one integration test per command, it is the largest test surface of the three.
- **c5 (minor; S-04.01.05, Q-09).** The waiting-list setting is "stored and read; what it does is decided elsewhere".
  Reading a value with no defined effect leaves X4 unresolved. Reproducing legacy's crash with the switch at "1" would
  mean building a failure on purpose.
- **c6 (minor; S-04.03.08).** The one-transaction sample reload satisfies the "failed reset leaves old data" AC. The
  double guard (`NODE_ENV` and `ALLOW_SAMPLE_DATA=1`) must also be set in CI and local E2E. That is counted only
  loosely. QR-19 holds as stated.

#### Worst finding per alternative
- a: serious: the documented `crypt('pw')` SQL leaks plain passwords to shell and DB logs (a1). The SPA "next page
  load" gap (X1) and the unclassified waiting-list drop (X4) are also open.
- b: fatal unless the owner approves: settings fixed at start break the "no restart" AC of S-04.01.01..03 and
  S-04.02.04, with no allowed difference kind (b1). QR-19's test also cannot exist (b2).
- c: serious: an administrator CLI that no story asks for, a regression under the brief until approved, justified
  by a false claim that QR-22 forces it (c1).

## Appendix C: how the attack's findings on the chosen alternative are handled

- **X1 next page load with React: answered by DR-02.** Pages are rendered per request, so the settings reach every page on
  the next load.
- **X2 unlock does not clear the per-address limit: adopted.** Listed with the QR-14 `approved-change`; the README's unlock
  statement says so.
- **X3 empty sender: adopted in DR-07.**
- **X4 waiting-list switch: adopted.** It is kept, with legacy's outcome (DR-06 b4); no difference beyond QR-07's status and
  page.
- **a1 passwords in SQL: adopted.** No `crypt()` in the README; the prompting password script (DR-05).
- **a2 email case and duplicates: adopted.** The schema adds no unique or lower-case constraint on email, so the
  administrator's inserts behave as in legacy. The sign-in compares the stored email without regard to case, which
  fixes B-05 (an account stored with capital letters could never sign in: it blocks a task). That fix is an
  `unobservable-fix`, because legacy's pages cannot create such an account (#140).
- **a4 five settings, reset in one transaction: adopted.** The test-data script writes all five settings and runs in one
  transaction.
- **a6 bad zone: adopted.** One guarded helper validates the zone and falls back to UTC.

## Change log

- Created in the design pull request.
