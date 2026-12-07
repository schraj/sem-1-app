# DR-09: Dates, times and the site time zone

Status: proposed, in the design pull request; not yet reviewed by the operator.

Chosen alternative: b (amended: one application clock).

## Decision

**Where date rules live.** Every date rule and every date shown is computed with Luxon, in the site time zone, in one server module. That module reads "now" from one application clock.

**Closing instant.** It keeps legacy's arithmetic: local midnight of the day before, plus 17 elapsed hours.

## Summary

- **Chosen:**
  - **Luxon module.** One module (`time`) is the only importer of Luxon. It provides:
    - "today" in the site zone;
    - the closing instant;
    - the two date formats.
  - **Clock.** One `clock` function supplies "now" to every rule: closing, lockout and booking times. Tests replace it.
  - **Dates in the database.** Seminar dates are stored as SQL `date` and passed around as `YYYY-MM-DD` strings.
  - **Lint.** A lint rule forbids `Date`-based local-time methods and Luxon outside the module.
- **What it costs:**
  - one dependency;
  - DST days keep legacy's 18:00 and 16:00 closing (B-13 kept, D-02);
  - E2E specs that need time to pass move a test seminar's date instead of the clock.
- **Rejected:**
  - (a) process `TZ`: global, and shared by everything;
  - (c) native Temporal: the runtime's support is checked only locally, and a polyfill fallback would go untested;
  - (d) date-fns-tz: the third-party zone add-on in place of date-fns's own.
- **Revisit if** Temporal is available on every supported Node.

## Read first in the briefing

§2 Walkthrough A (dates on the list and on the booking page); §3 Glossary: "closing time"; §4 (clock-change question).

## Appendix A: the alternatives

Each alternative was written by a separate subagent that saw none of the others. They are reproduced as written; where the record's decision differs from the alternative's text, the decision and Appendix C govern.

### DR-09 alternative a: As legacy — JavaScript `Date` in a process whose `TZ` is the site zone; closing = local midnight of the day before + 17 elapsed hours

#### What it is
- The Node server process runs with `process.env.TZ` equal to the site zone (the `timezone` setting, default
  `Europe/London`), so every local-time operation of the built-in `Date` (`getDate`, `new Date(y, m, d)`, etc.) is in
  that zone, as PHP's `date_default_timezone_set` makes legacy's `date()`/`strtotime()` work (QR-01 cites `includes/common.php:26`).
- Because the setting lives in the database and is read on every request (S-04.03.x "applies from the next page load"),
  the request's settings loader compares the value it reads with `process.env.TZ` and assigns it when it differs (Node
  ≥ 13 resets its zone cache when `TZ` is assigned). The name is first checked with `new Intl.DateTimeFormat('en', {timeZone})`
  (throws `RangeError` on an unknown name); an unknown or missing name falls back to `Europe/London` and is logged.
- Calendar arithmetic and formatting use **date-fns** (works in the process's local zone): `startOfDay`, `subDays`,
  `addHours` (adds elapsed milliseconds), `format`.
  - "Today" for the list (S-02.01.01): `format(now, 'yyyy-MM-dd')`, compared as text against the seminar date.
  - Closing instant (S-03.01.05/06): `addHours(subDays(parseISO(seminarDate) /*local midnight*/, 1), closeHour)`;
    booking is closed when `now >= closing`. Because `addHours` counts elapsed time, the instant is 18:00 BST on the
    spring change Sunday and 16:00 GMT on the autumn one, exactly as legacy (B-13/D-02 kept, as the defects rule asks
    for a low, non-blocking defect).
  - Display: `format(d, 'EEE d MMM yyyy')` → "Mon 7 Dec 2026" (S-02.01.03); `format(d, 'EEEE d MMMM yyyy')` on the
    booking page and in the mail (S-03.01.03, mail story). Start time, title and room are shown as stored text.
- Data: `seminar_date` is a PostgreSQL `date`; the `pg` type parser for `date` (OID 1082) is set to return the raw
  `YYYY-MM-DD` string so that the driver never turns it into a `Date` by itself. Recorded moments (booking made,
  cancelled, sign-in times) are `timestamptz`, unaffected by `TZ` (S-04.01.04).
- "Now" comes from one injectable clock function, so unit tests can place it at any instant.
- All of this lives in one module (`server/src/time.ts`); a lint rule (`no-restricted-syntax` / `no-restricted-imports`)
  forbids local-time `Date` getters and date-fns imports outside it.

#### How it meets the requirements
- QR-01: every computed and shown date uses the one configured zone whatever the host's zone is; unit tests run with
  the clock at instants where the UTC and London dates differ (e.g. 23:30 UTC in BST).
- S-02.01.01 (today, listed all day), S-02.01.03 and the long-date line, S-03.01.05 (closed from 17:00 the day before,
  re-checked on submit), S-03.01.06 (clock-change days reproduced by construction, not by a special case),
  S-04.01.04, S-04.01.08 (the hour comes from config and drives both rule and note text), the settings story (change
  without restart).
- Strains: S-04.01.04's "whatever the server's own clock zone is" holds only for code that runs inside this process
  with `TZ` assigned; anything evaluated before the settings are first read (start-up logs) uses the host zone.

#### Costs
- Build: small — one module of ~60 lines plus the type parser; date-fns is the conventional library, nothing hand-written.
- Run: none; one string comparison per request.
- Test: unit tests for today/closing/format at UTC-vs-London boundaries and both 2027 change days (fast, no I/O).
  The clock-change cases cannot run on legacy (its clock cannot be moved) → `one-side-only` unit tests; normal-day
  closing is a parity spec against seeded "today"/"tomorrow" seminars. No extra CI minutes. Test scripts must set
  `TZ` explicitly (e.g. in the Vitest setup) or results depend on the runner (GitHub runners are UTC).
- Learn: low for anyone who knows JS `Date`; the hidden part is that correctness depends on a process-global
  variable, which the module's header comment and the lint rule must explain.

#### Risks and early signs
- **Global mutable state**: a test or library that sets `TZ`, or two different zones in one process (e.g. tests in
  parallel threads), silently shifts dates. Early sign: a unit test that runs the list query with host `TZ=UTC` and
  site zone London at 00:30 BST fails.
- **Date leaking past the module** (someone uses `new Date().getDate()` or lets `pg` parse a `date`): off-by-one day
  near midnight. Early sign: the lint rule; an integration test of the list at 23:30 UTC.
- **Unknown zone name** in the settings: Node would silently use UTC; mitigated by the validation above (legacy's own
  behaviour with a bad name is unconfirmed — record as a question if it matters).
- **ICU data**: official Node images carry full ICU with zone data; a slim custom image without it would break
  validation. Early sign: start-up self-check formats a known instant in `Europe/London`.
- **Keeping B-13** may surprise a reviewer who reads "17:00"; it needs its `differences.md`-free justification
  (behaviour is legacy's) and a code comment citing S-03.01.06.

#### Cost of reversing it later
Low to moderate, provided the lint rule kept all date code in `time.ts`: replacing it with explicit-zone arithmetic
(e.g. `Temporal` or `date-fns-tz`) changes that module and its unit tests only; the stored data (`date`,
`timestamptz`) and the parity specs do not change. Switching the closing rule to 17:00 wall-clock is a one-line change
plus an approved difference. If date code has leaked across the server, every local getter must be found and rewritten.

### DR-09 alternative b: Luxon with an explicit zone everywhere

#### What it is
- **Library:** `luxon` (with `@types/luxon`) on the server only. The browser never computes or formats a date: the
  server sends dates already worded ("Mon 7 Dec 2026", "Thursday 17 December 2026"), so the browser's zone and
  locale cannot change what a user reads.
- **One module, `server/src/time/`,** is the only code that imports Luxon. It exposes: `siteZone()` (the `timezone`
  setting read from the settings table on each request, as legacy reads it; missing row -> `Europe/London`;
  checked with `IANAZone.isValidZone`), `today(zone)` -> `'YYYY-MM-DD'`, `closingInstant(seminarDate, zone)`,
  `isClosed(seminarDate, zone, now)`, `shortDate(...)`, `longDate(...)`. Every `DateTime` is created with
  `{ zone }` passed explicitly (`DateTime.now().setZone(zone)`, `DateTime.fromISO(d, { zone })`); a lint rule
  (`no-restricted-imports` / `no-restricted-syntax`) forbids `luxon` outside the module and forbids `new Date()`,
  `Date.now()` and `toLocale*String` in server code outside it, so no path can fall back to the process zone.
- **Clock:** the module reads "now" from Luxon's `Settings.now`. Unit tests set it to fixed instants; the new
  application's test-only route (off unless switched on, QR-16) may set an offset for E2E set-up.
- **Storage (PostgreSQL):** `seminar_date` is `date`, `start_time` stays free `text` shown as stored (S-04.01.04);
  recorded moments (booking made, cancelled, failed/last sign-in, lock) are `timestamptz`. The `pg` type parser
  for `date` (OID 1082) is set to return the plain string, so node-postgres never turns a date into a JS `Date` at
  server-local midnight. SQL never uses `CURRENT_DATE`/`now()::date` for "today": the module computes today in the
  site zone and passes it as a parameter (`WHERE seminar_date >= $1::date ORDER BY seminar_date, title`).
- **Closing rule:** `DateTime.fromISO(date, { zone }).minus({ days: 1 }).startOf('day').plus({ hours: closeHour })`.
  Luxon adds hours as elapsed time, so this reproduces legacy exactly: 17:00 on ordinary days, 18:00 BST on the spring
  change day, 16:00 GMT on the autumn one (S-03.01.06, D-02/B-13 kept: low, no data loss, defects rule says keep).
  Switching to wall-clock 17:00 later is a one-word change (`.set({ hour: closeHour })`). `closeHour` comes from
  file configuration (S-04.01.08).
- **Formatting:** fixed token strings with a fixed locale, `toFormat('ccc d LLL yyyy', { locale: 'en-US' })` for the
  list and `'cccc d LLLL yyyy'` for the booking page, the cancel page and the mail (S-02.01.03, S-03.01.03,
  S-03.02.02, S-03.03.01). `en-US` rather than `en-GB` because recent ICU writes September as "Sept" in `en-GB`; the
  tokens, not the locale, decide the order.
- **Elapsed-time rules** (lockout, session idle) use `timestamptz` and millisecond differences, never the zone.

#### How it meets the requirements
- QR-01, S-04.01.04: one zone, from the setting, default `Europe/London`, independent of the server's `TZ`; CI runs
  the unit tests with `TZ=UTC` and again with `TZ=Pacific/Auckland` to prove it.
- S-02.01.01 / S-02.01.06 (today, whole of its own day), S-02.01.02 ordering, S-03.01.05 and S-03.01.06 closing,
  S-03.02.02 mail date, S-03.03.01 cancel page.
- Strain: S-04.01.04's inferred "unknown zone -> server default (UTC in test), no message". The module falls back to
  `UTC` explicitly, not to the process zone, which matches legacy in its environment; recorded as an assumption.
- Strain: S-03.01.06 and the clock-change half of S-03.01.05 cannot run on legacy (its clock cannot be moved):
  `one-side-only`, held by unit tests at 2027-03-28 and 2027-10-31 and an integration test through the route.

#### Costs
- Build: one module (~100 lines) plus table-driven unit tests; the type-parser line and the lint rule. About a day.
- Run: one dependency (~70 kB, no native code, uses the runtime's built-in ICU/IANA data; Node's full ICU suffices).
- Test/CI: unit tests run in seconds; the extra `TZ` matrix leg adds well under a minute. No E2E cost beyond the
  specs already needed.
- Learn: Luxon's API is small and documented; a newcomer needs one rule ("dates only through `time/`; always pass
  the zone"), which the lint enforces. Must learn that `plus({ hours })` is elapsed and `plus({ days })` is calendar.

#### Risks and early signs
- ICU/tzdata on the runner differs from production -> different month abbreviations or DST rules. Shows as a failing
  format unit test (asserts "Sep", "Mon 7 Dec 2026") and the DST-day tests on the CI image.
- A developer uses `new Date()` or Postgres `now()::date` in a new query -> wrong "today" near midnight. The lint
  catches the JS side; an integration test of the list at 23:30 UTC on a day where London is already the next day
  (BST evening) catches the SQL side.
- node-postgres `date` parsing left at default -> dates shift a day on a server west of UTC; the `TZ` matrix leg shows it.
- Luxon invalid `DateTime` (bad zone or malformed `seminar_date` text) returns `Invalid DateTime` silently rather than
  throwing; legacy treats a malformed date as always closed (inferred). The module checks `isValid` and treats
  invalid as closed; a unit test pins it.

#### Cost of reversing it later
Low. Luxon lives in one module behind six functions with plain-string inputs and outputs; replacing it (with
`date-fns-tz`, Temporal once Node ships it, or hand-written `Intl`) touches that module and its unit tests only. The
storage choices (`date`, `text`, `timestamptz`) and "today passed as a parameter" are independent of the library and
would stay.

### DR-09 alternative c: The Temporal API (native in Node, polyfill only where missing)

#### What it is
- All date and time logic is on the server, in one module (`server/src/time/`), written against the standard
  `Temporal` global. Node 26 (the local toolchain, V8 14.6) ships `Temporal` natively: checked on 2026-12-06 with
  `node -e` (`typeof Temporal === "object"`). CI pins the same Node major in `.nvmrc` / `setup-node`. A polyfill
  (`temporal-polyfill`, maintained, ~20 kB) is added only if the pinned runtime lacks the global; a start-up check
  fails fast with a clear message rather than running without it. The browser never computes dates: the React pages
  receive dates already formatted as text, so no browser polyfill is needed.
- **Types used, one per kind of value** (S-04.01.04):
  - Seminar date: `Temporal.PlainDate` (PostgreSQL `date`). Start time stays free text, shown as stored.
  - Recorded moments (booked, cancelled, failed/last sign-in): `Temporal.Instant` (PostgreSQL `timestamptz`).
  - The site zone: a string from the `timezone` setting, validated once with `Temporal.ZonedDateTime` construction;
    missing → `Europe/London` (S-04.01.04).
- **PostgreSQL boundary:** the `pg` type parsers for `date` (OID 1082) and `timestamptz` (1184) are overridden to
  return the raw text, which the repository layer turns into `PlainDate.from` / `Instant.from`. No JS `Date` is
  created anywhere; a lint rule (`no-restricted-globals`/`no-restricted-syntax` on `Date`) holds that.
- **The clock** is injected: `now(): Temporal.Instant`, `Temporal.Now.instant()` in production, a fixed or offset
  instant in unit tests and (through the test-only route, off by default, QR-16) in E2E on the new application.
- **The rules, each a few lines:**
  - today = `now.toZonedDateTimeISO(zone).toPlainDate()` (S-02.01.01, list filter passed to SQL as a date string).
  - closing instant = `seminarDate.subtract({days:1}).toZonedDateTime(zone).add({hours: closeHour})` — start of
    the day before plus 17 *elapsed* hours, which reproduces legacy exactly: 2027-03-28 gives 18:00 BST
    (`2027-03-28T18:00:00+01:00[Europe/London]`, checked in Node), autumn gives 16:00 GMT (S-03.01.06, D-02, B-13).
    Keeping 17:00 on the clock instead would be one change (`withPlainTime({hour: closeHour})`); the choice stays
    with B-13 / D-02, not with this library.
  - Date text: our own two functions with fixed English day and month names (`Mon 7 Dec 2026`,
    `Monday 7 December 2026`), not `toLocaleString`, because ICU's en-GB output inserts a comma
    (`Mon, 7 Dec 2026`, checked in Node) and varies with the ICU build (S-02.01.03, S-03.01.03, S-03.02.02,
    S-03.03.01).

#### How it meets the requirements
- QR-01: every rule takes the zone explicitly; the server's own zone (`TZ`) is never read, so the result is the same
  on a UTC CI runner and a London laptop. Unit tests run with `TZ=Pacific/Kiritimati` to prove it.
- S-03.01.05 / S-03.01.06: the closing rule is exact around clock changes because Temporal does the zone arithmetic
  from the IANA data bundled in Node's ICU; unit tests at 16:59:59/17:00 and at both 2027 clock-change Sundays.
- S-04.01.04 "unknown zone ignored, server default applies (UTC in test)": strains this design, which would rather
  reject the name. To keep legacy, an invalid name falls back to `UTC` (the documented legacy test default), logged
  once as a warning; whether to keep that is a question item.
- QR on lockout (elapsed time): `Instant` arithmetic, independent of the zone.

#### Costs
- Build: small; the module is ~100 lines plus tests. No date library to choose or wrap.
- Run: nothing extra with native Temporal; polyfill (if ever needed) adds ~20 kB and slower arithmetic, irrelevant here.
- Test: unit tests run in milliseconds; no extra CI time. Parity on clock-change days is not testable on legacy
  (its clock cannot be set): those cases are unit-only (`one-side-only`).
- Learn: Temporal is new; a newcomer may know only `Date` or date-fns. The types are well named and MDN documents
  them; the module's README section explains the three types and why `Date` is banned. Moderate.

#### Risks, and what shows each early
- Runtime without native Temporal (a different Node in CI, or a future host): the start-up check fails the first CI job.
- Temporal edge-case differences between Node versions or the polyfill: the clock-change unit tests catch them.
- Newcomers reaching for `Date` or `toLocaleString`: the lint rule fails the PR.
- `pg` returning `Date` objects if the type-parser override is lost: an integration test reads a `date` near midnight
  UTC with `TZ` set to a far zone and checks the value is unchanged.
- Tool support (some libraries, e.g. validation or JSON, do not know Temporal types): values are serialized as ISO
  strings at the boundary; shows up as a type error at compile time.

#### Cost of reversing it later
Low to moderate. The Temporal use is confined to the time module and the repository mappers (dates in and out of
PostgreSQL); pages, mail and the API only see formatted strings. Moving to another library means rewriting that
module and the mappers (~a day) and rerunning its unit tests; the database schema and the tests' expectations do not
change.

### DR-09 alternative d: date-fns with date-fns-tz

#### What it is
- **Libraries:** `date-fns` (v4) for date arithmetic and formatting, `date-fns-tz` (v3, maintained separately from
  date-fns, works with v3/v4) for zone conversion: `toZonedTime`, `fromZonedTime`, `formatInTimeZone`. Both are
  plain functions over the built-in JS `Date`; the time-zone rules come from Node's built-in ICU (`Intl`), so no
  zone database is shipped or updated by us; it updates with the Node version.
- **Where it runs:** on the server only. One module, `server/src/time/siteTime.ts`, is the only file that imports
  `date-fns-tz`; a lint rule (`no-restricted-imports`) forbids it elsewhere, and forbids `new Date()` outside the
  clock module. React receives already formatted strings from the API ("Mon 7 Dec 2026", "Wednesday 6 January
  2027") and never formats dates itself, so the browser's own zone cannot leak in.
- **Data:** seminar date is PostgreSQL `date`, start time is `text` as recorded (S-04.01.04: shown without
  conversion); instants (booking made/cancelled, failed/last sign-in) are `timestamptz`. The `pg` type parser for
  `date` (OID 1082) is overridden to return the `YYYY-MM-DD` string, so no seminar date ever becomes a JS `Date` at
  server-local midnight.
- **The zone:** read from the `timezone` setting per request; missing gives `Europe/London`; an unknown name is
  detected with `Intl.DateTimeFormat(undefined, {timeZone})` in a try/catch and falls back to the server default
  (UTC in the container), silently, as legacy does (S-04.01.04, inferred criterion).
- **The rules, each one function, all taking an injected `now: Date` from a clock module:**
  - `todayInSite(now, tz)` = `formatInTimeZone(now, tz, 'yyyy-MM-dd')`; the list query compares
    `seminar_date >= $today` as strings/dates (S-02.01.01).
  - `closingInstant(seminarDate, tz)` = `addHours(fromZonedTime(dayBefore + 'T00:00:00', tz), 17)`: local midnight
    of the day before plus 17 *elapsed* hours, which reproduces legacy's 18:00 BST / 16:00 GMT on clock-change days
    (S-03.01.06, D-02, B-13). If the owner chooses the README reading instead, the same module changes to
    `fromZonedTime(dayBefore + 'T17:00:00', tz)`: one line.
  - `shortDate` = `'EEE d MMM yyyy'`, `longDate` = `'EEEE d MMMM yyyy'` with the `enUS`/`enGB` locale (English names,
    day without leading zero), applied to the stored date string treated as a calendar date (no zone shift).
  - A malformed stored date (not `YYYY-MM-DD`) parses to Invalid Date; `closingInstant` then treats the seminar as
    closed, matching the inferred legacy behaviour (part-c note).

#### How it meets the requirements
- **QR-01 / S-04.01.04:** one zone for "today", the closing instant and every shown date, independent of `TZ`; CI runs
  the unit tests under `TZ=Pacific/Auckland` and `TZ=UTC` to prove it.
- **S-03.01.05:** closed from the instant on, checked on GET and again on POST (form left open past 17:00).
- **S-03.01.06 / D-02 / B-13:** legacy's elapsed-hours arithmetic is reproduced exactly; unit tests at 28 Mar 2027
  17:30 BST (open) and 31 Oct 2027 16:30 GMT (closed).
- **S-02.01.0x date column, S-03.02.02 mail line, cancel page (S-03.03.x):** the two format tokens above.
- **Strain:** the clock-change and late-evening cases cannot be shown on legacy (its clock cannot be moved), so they
  are unit/integration tests only and the parity spec is `one-side-only`.

#### Costs
- **Build:** small; about 60 lines in one module plus its tests. Two dependencies (~small, tree-shaken).
- **Run:** none beyond the bundle; no zone data to maintain.
- **Test:** pure functions with an injected `now`; fast unit tests (vitest), no fake timers needed. The integration
  test of the list at a UTC/London boundary sets the clock through the test-only clock route. No extra CI minutes.
- **Learn:** date-fns is widely known; the catch a newcomer must learn is that JS `Date` is an instant with no zone,
  so all zone work goes through `siteTime.ts`. Format tokens are Unicode-style (`d`, `MMM`, `EEEE`), unlike PHP's.

#### Risks and early signs
- **`date-fns-tz` is a separate, single-maintainer project** that lags date-fns majors. Sign: peer-dependency warning
  on `npm install` or no release for a new date-fns major. Fallback: `@date-fns/tz` (`TZDate`, by the date-fns team).
- **Accidental zone shift of a calendar date** (`new Date('2026-12-07')` is UTC midnight; `pg` default parsing is
  server-local midnight). Sign: a unit test run under `TZ=America/Los_Angeles` showing the day before.
- **Node ICU tzdata older than a real-world rule change.** Sign: none for Europe/London in practice; note it in the
  README with the Node version.
- **Invalid-zone fallback differs from PHP** (date-fns-tz throws `RangeError` or yields Invalid Date). Sign: the unit
  test with `timezone = 'Not/AZone'`.

#### Cost of reversing it later
Low. Every use is behind `siteTime.ts`'s five functions and the lint rule keeps it so; replacing the library
(Luxon, Temporal, `@date-fns/tz`) means rewriting that module against the same unit tests. The data model (`date`,
`text`, `timestamptz`) does not depend on the library and would not change.

## Appendix B: the attack

Written by a subagent that wrote none of the alternatives; it names the requirements it tested each against.

### DR-09 attack: dates, times and the site time zone

Read: brief.md, alts DR-09-a..d, `requirements/requirements.md` (S-02.01.01/03/06, S-03.01.04/05/06, S-03.02.02,
S-03.03.01, S-04.01.04/08, S-04.02.01/04, S-04.03.08, B-13, D-02), `docs/quality-requirements.md` (QR-01, QR-11,
QR-14, QR-16). No process was started; library claims checked against general documentation knowledge only.

#### Findings that hit every alternative
- **S-04.01.04, S-04.02.01 — PostgreSQL `date` is not legacy's storage.** All four store `seminar_date` as `date`.
  S-04.01.04 says dates are "stored as local wall-clock text", S-04.02.01 says "nothing checks the values: a date not
  written as YYYY-MM-DD is compared as text". With `date`, an administrator's malformed insert is refused. That may be
  a defensible fix (a malformed date hides or misplaces a seminar), but none of the four names it as a difference or
  says which kind it is. b and d also build an "invalid date counts as closed" path that a `date` column makes
  unreachable, which is dead code under the economy rule. **minor** (only administrators editing the database can see
  it), but it must be listed.
- **S-03.01.05 parity at the 17:00 boundary.** On legacy, booking "tomorrow's" seminar works before 17:00 London and
  is refused after it, so a parity spec that expects one fixed outcome fails for part of every day. Legacy's clock
  cannot be moved. None of the four says how a spec run at real time avoids this. **minor** for b, c and d; a is
  worse, see below.
- **S-03.01.06 is inferred, with confidence low.** All four pin it with unit tests only (`one-side-only`). Legacy is
  never shown to agree, so these tests prove the inference, not parity. Every alternative counts this as free. **minor**.

#### a: as legacy, `Date` with `process.env.TZ` set to the site zone, plus date-fns
- **QR-01, S-04.01.04 (serious).** Correctness depends on a global setting that is changed while the process runs.
  Requests share one process, so it holds only because every request wants the same zone. It also changes the local
  time used by every library: logs, session cookies, and nodemailer's `Date` header if it formats local time. It holds
  only after the settings have first been read. The plan says unit tests "must set `TZ` explicitly", which admits that
  the pure functions give answers that depend on the host. QR-01's "whatever the server's own clock zone is" is met by
  the setting being in force, not by how the code is written.
- **Behaviour of a global `TZ` in tests (serious).** Vitest test files that run in parallel within one process
  (`threads` pool), or a test that sets `TZ`, change the dates for every other test. In worker threads `process.env`
  is a copy, so assigning `TZ` there is not safe to rely on. The alternative names the risk but does not count the
  cost of controlling it: forcing the `forks` pool and one zone per run.
- **S-03.01.05 parity (serious).** The alternative plans the normal-day closing as "a parity spec against seeded
  'today'/'tomorrow' seminars". The "tomorrow" case flips at 17:00 London, so the spec fails for part of every day,
  hourly scheduled runs included, or it can only assert the "today" case.
- **S-04.01.04, inferred criterion (minor).** It falls back to `Europe/London` for an unknown zone name and says
  legacy's behaviour is "unconfirmed". The requirement states it: an unknown name gives the server default (UTC in
  test), silently. As written this is an unlisted difference.
- **Lint rule (minor).** `no-restricted-syntax` cannot tell a `Date`'s `getDate` from any other object's method
  without type information, so the rule either bans the property name everywhere or misses uses.
- **Claims checked.** That Node clears its time-zone cache when `TZ` is assigned (Node 13 and later): correct.
  `parseISO('YYYY-MM-DD')` gives local midnight, `subDays` works on the calendar and `addHours` on elapsed time, so it
  gives 18:00 BST and 16:00 GMT: correct. "Low to moderate" cost of reversal is right only if the lint really
  confines the code.

#### b: Luxon with an explicit zone everywhere
- **QR-01, QR-11, QR-14 (minor).** "Now" comes from Luxon's `Settings.now`. When E2E moves it through a test route,
  only the date rules move. Sessions and the lockout run on `Date.now()` or PostgreSQL `now()` and keep the real time,
  so a spec that combines the two sees mixed clocks. The global `Settings.now` also shifts every test in the same
  worker.
- **Overlap with DR-12 (minor).** A test-only route that sets a clock offset is a new test route that DR-12 has to
  allow. It must also be off unless switched on (QR-16), and an offset spec cannot be a parity spec (see above). The
  cost is not counted.
- **S-04.01.04 (minor).** Falling back to `UTC` explicitly rather than to the process zone matches legacy only where
  the host is UTC. The alternative records this as an assumption, which is fair.
- **Economy (minor).** One dependency for about 100 lines. That is acceptable, but `Intl` and the date code would also
  do the job. Luxon is a conventional choice, not the only one.
- **Claims checked.** `plus({hours})` adds elapsed time and `minus({days})` works on the calendar, so the result
  matches legacy: correct. `IANAZone.isValidZone` and `Settings.now` exist. Recent CLDR gives "Sept" in en-GB, so
  forcing `en-US` with tokens `ccc d LLL yyyy` / `cccc d LLLL yyyy` is sound. It does depend on Node's full ICU,
  which is the default build. "About a day" to build is plausible.

#### c: Temporal (native in Node 26)
- **Availability rests on one local check (serious).** "Node 26 ships Temporal natively" is backed only by a `node -e`
  run on this machine. V8's Temporal needs ICU and the Rust `temporal_rs` crate, and whether a given Node build turns
  it on has varied. CI on ubuntu-latest must pin the same major, and every future host is tied to it. Keeping a
  polyfill fallback means two code paths, and the polyfill path is never tested in CI. `decisions.md` still says
  "polyfill until Node ships it", so the two documents disagree. TypeScript types for `Temporal` depend on the TS
  version's `lib` setting. The alternative does not mention this; if the types are missing, it needs the polyfill's
  types or a types package.
- **Global `pg` override for `timestamptz` (serious).** `types.setTypeParser(1184, …)` changes every user of the
  `pg` module in the process, including a session store or rate limiter (DR-05, DR-10) that shares the pool and
  expects `Date`. It could be scoped per client, but that work is not counted. Banning `Date` everywhere with lint also
  conflicts with libraries that take a `Date` (cookie expiry, mail headers); each one needs an exception.
- **Economy: hand-written formatting (minor).** The fixed English day and month tables duplicate what `Intl`
  (`formatToParts` with `en-US`) does. The reason given, the comma, can be removed without hand-written tables.
- **Learning cost for a newcomer (minor).** Three Temporal types plus ISO conversion at every boundary. The
  alternative rates this "moderate", which is fair, but the maintenance criterion counts it against.
- **S-04.01.04 (minor).** It falls back to UTC explicitly, the same as b, and raises a question item; the warning is
  only logged.
- **Claims checked.** `PlainDate.toZonedDateTime(zone)` with a string argument gives the start of the day, and
  `.add({hours})` on a ZonedDateTime adds exact time, so 18:00 BST on 2027-03-28 is right. ICU's en-GB inserting a
  comma: correct.

#### d: date-fns with date-fns-tz
- **Economy, "conventional choice" (serious).** date-fns v4 has a first-party zone package, `@date-fns/tz`
  (`TZDate`). The alternative picks the separate, single-maintainer `date-fns-tz` and names the first-party package
  only as a fallback. Two libraries do one job, and the second one is not the conventional one.
- **Misuse risk (minor).** `toZonedTime` is listed among the functions used, though none of the rules needs it. It
  returns a `Date` whose instant is deliberately wrong. A newcomer who formats or compares its result with plain
  date-fns gets times shifted by the UTC offset, and the lint confines the import but not the misuse.
- **Test clock route (minor).** Same as b: a test-only clock route is added (DR-12, QR-16), it moves only the date
  rules, and it cannot be used in parity.
- **S-04.01.04 (holds).** It falls back to the process default, silently, which is closest to the inferred legacy
  rule.
- **Claims checked.** `fromZonedTime('…T00:00:00', tz)` reads the text as wall time in the zone, and `addHours(…, 17)`
  adds elapsed time, so it matches legacy. `formatInTimeZone(now, tz, 'yyyy-MM-dd')` gives "today": correct.
  `date-fns-tz` 3.x declares date-fns 3 or 4 as its peer: correct as far as known. "Two dependencies, tree-shaken"
  matters little on a server.

#### Worst finding per alternative
- a: **serious**. Correctness depends on a global `process.env.TZ` changed while the process runs, which every
  library and every parallel test share, and its planned "tomorrow" parity spec fails for part of every day.
- b: **minor**. A Luxon-only `Settings.now` test clock leaves sessions and the lockout on the real time, and it needs
  a test route DR-12 has not allowed; the `date` column (shared finding) also goes unlisted.
- c: **serious**. Native Temporal rests on one local `node -e` check, with an untested polyfill fallback, and the
  global `pg` `timestamptz` override may break libraries that share the pool.
- d: **serious**. It picks the third-party `date-fns-tz` over date-fns's own `@date-fns/tz`, against the
  conventional-choice rule.

## Appendix C: how the attack's findings on the chosen alternative are handled

- **b clock (sessions and lockout on real time): adopted.** One application clock serves every application rule. Luxon's
  `Settings.now` reads it. Session expiry is the session store's own and is tested by moving the stored expiry. No
  test-only clock route: E2E specs move a test seminar's date instead (DR-12).
- **`date` column (shared finding): adopted in DR-03.** It is listed as a difference.
- **"Tomorrow" spec fails for part of the day (shared): adopted.** Specs that need "closes tomorrow at 17:00" create a
  seminar relative to the server's today through a test route. On legacy they use seeded seminars whose state is stable
  at the time of day the spec runs; the spec states which.

## Change log

- Created in the design pull request.
