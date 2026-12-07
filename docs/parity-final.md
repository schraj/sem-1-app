# Parity, final (stage 10, recomputed after the answers round)

- **True at:** commit `a76fcad` (head of PR #210, the last code change, labelled `parity-full`); merged to `main` as
  `38f4b49`. The only commit between them on `main` is `904d001` (#211), which changes `ci/merge-check.mjs` and its
  unit test and nothing the suite or the application runs. This replaces the stage-10 figures computed from run 47833326729 at
  `ba034ed` (PR #176): since then the answers round changed specs, exceptions and differences (PRs #198 to #205).
- **Computed from:** GitHub Actions run 47930488985 (`pull_request`, PR #210, label `parity-full`, head
  `a76fcad84c047eddbdb4bdd7449e5bc5ca520e5d`): `e2e-full (1)`, the whole new-target suite, 22:07:31Z–22:15:44Z,
  success; `parity-legacy (1)`, the whole legacy suite, 22:09:02Z–22:13:06Z, success; `parity`, the comparison
  (including the check that every exception and pending allowance is approved by the reviewer),
  22:15:46Z–22:16:29Z, success. All on 2026-12-07. The JUnit reports of the two suite jobs (artifacts
  `junit-e2e-full-1` and `parity-legacy-1`) were also compared locally with the same tool
  (`.agentic/skills/parity-e2e/scripts/parity.py compare`), the same exceptions file, the (empty)
  `e2e/pending-allowed.yaml` and `requirements/requirements.json`; the local result is identical to the run's
  summary, and the figures below are from it.
- **One reviewer:** the second reviewer (Astra) is unavailable (usage limit; `docs/second-reviewer-log.md`).

## What "preserved" counts

The brief's definition, applied here: **a story is preserved only when every acceptance criterion has a test that ran
on both applications and passed, or an approved exception.** The comparison tool's own "preserved" is per story from
test results ("74 in scope · 52 tested · 52 preserved · 22 untested"); it does not know which criteria a story's tests
hold, so it is not used for the count below. Each story was read criterion by criterion against
`requirements/requirements.json`, `e2e/COVERAGE.md`, the specs under `e2e/specs/` and `e2e/parity-exceptions.yaml`.
A criterion held only by unit, integration or new-only tests does not count as preserved, however well the new
application is tested there, unless an approved exception covers that criterion's legacy pin. An `approved-change`
difference that no page can show (so no pin and no exception exists) leaves its criterion not preserved.

## Totals

**Tests** (legacy report 153 tests, new report 152; 0 failed, 0 skipped, 0 retried or flaky in either report; the
suite runs with `retries: 0`):

| Class | Tests |
|---|---|
| parity (passed on both) | 139 |
| regression, approved exception (`@legacy-only` pins of fixed legacy bugs and of `approved-change` differences) | 14 |
| not run on legacy, approved exception (`@new-only`) | 13 |
| pending | 0 |
| divergence | 0 |
| broken | 0 |
| **total** | **166** |

All 27 exception entries were used by this run and approved by the reviewer; the comparison lists no stale exception
and no unapproved difference. `e2e/pending/` is gone and `e2e/pending-allowed.yaml` is empty.

Since the stage-10 run (159 tests): the two pending pins (D-17, D-19) joined the suite as approved `@legacy-only`
pins, each with a `@new-only` partner; the two parity tests of B-09 (S-03.01.09) became `@legacy-only` pins after the
owner's decision D-23, with one more pin in S-03.01.08 and one `@new-only` test of the refusal at "Full"; three
parity tests of the redirects from legacy's page addresses (D-16, A38) were added.

**Stories** (74 in the build scope, which is the whole of the requirements: 74 of 74):

| Class | Stories |
|---|---|
| preserved | 10 |
| not preserved: one or more criteria held on the new side only, or differing by an `approved-change` difference no page can show, or a criterion with no test | 42 |
| not preserved: a criterion is a `regression` difference | 0 |
| untested end to end: no test of the story's own runs in the comparison | 22 |

No story is not preserved because a test failed. One, S-04.03.06, is not preserved because one criterion has no test
(above). Every other story outside "preserved" is there because a criterion cannot
be shown from legacy's pages (and so is held on the new side only, or by no test where the owner approved a
difference that no page shows: D-16's cookie and form precedence, D-22). No story is held back by a `regression`
difference any longer: D-16, D-17 and D-19, the operator-directed differences that kept four stories out at stage 10,
are `approved-change` since the owner's answers on #197; the two remaining `regression` entries (D-18, D-20) bear only
on untested stories (S-04.02.01, S-04.02.02, S-04.01.09).

## Triage of every result that is not parity

Every regression and not-run result has an approved exception entry in `e2e/parity-exceptions.yaml`, approved by the
reviewer (the review named in the Decision column, checked by the comparison job's approval step on this run); the
kinds and differences are in `docs/differences.md`. There are no pending results: the pins of D-17 and D-19, pending
at stage 10, are in the suite as `approved-change` exception pairs (#200), the operator having answered #160 through
the owner's decisions on #197.

| Test | legacy | new | Class | Decision |
|---|---|---|---|---|
| specs/F-01.01-sign-in.spec.ts :: [S-01.01.01] Sign in with email address and password › a sign-in form submitted from another site's page signs nobody in @new-only | missing | passed | not run | approved exception, legacy-bug (D-06); reviewer's approval 6218267105 on #154 |
| specs/F-01.01-sign-in.spec.ts :: [S-01.01.01] Sign in with email address and password › a sign-in form submitted from another site's page signs the person in (B-06 pinned) @legacy-only | passed | missing | regression | approved exception, legacy-bug (D-06); reviewer's approval 6218267105 on #154 |
| specs/F-01.01-sign-in.spec.ts :: [S-01.01.11] The destination after sign-in is not checked › a destination containing a line break leads to the seminar list, signed in @new-only | missing | passed | not run | approved exception, legacy-bug (D-05); reviewer's approval 6218267105 on #154 |
| specs/F-01.01-sign-in.spec.ts :: [S-01.01.11] The destination after sign-in is not checked › a destination containing a line break leaves the person signed in, on an empty page (B-02 pinned) @legacy-only | passed | missing | regression | approved exception, legacy-bug (D-05); reviewer's approval 6218267105 on #154 |
| specs/F-01.01-sign-in.spec.ts :: [S-01.01.11] The destination after sign-in is not checked › a destination on another site is followed as given (B-01 pinned) @legacy-only | passed | missing | regression | approved exception, legacy-bug (D-05); reviewer's approval 6218267105 on #154 |
| specs/F-01.01-sign-in.spec.ts :: [S-01.01.11] The destination after sign-in is not checked › a destination on another site written without its scheme is followed as given (B-01 pinned) @legacy-only | passed | missing | regression | approved exception, legacy-bug (D-05); reviewer's approval 6218267105 on #154 |
| specs/F-01.01-sign-in.spec.ts :: [S-01.01.11] The destination after sign-in is not checked › a destination on another site, with or without its scheme or with a space before it, leads to the seminar list instead @new-only | missing | passed | not run | approved exception, legacy-bug (D-05); reviewer's approval 6218267105 on #154 |
| specs/F-03.01-booking.spec.ts :: [S-03.01.04] Booking form › a booking form sent from another site while the member is signed in books a place @legacy-only | passed | missing | regression | approved exception, legacy-bug (D-06); reviewer's approval 6219011271 on #161 |
| specs/F-03.01-booking.spec.ts :: [S-03.01.04] Booking form › a booking form sent from another site while the member is signed in books nothing @new-only | missing | passed | not run | approved exception, legacy-bug (D-06); reviewer's approval 6219011271 on #161 |
| specs/F-03.01-booking.spec.ts :: [S-03.01.08] One active place per person › on a seminar past its capacity, a member who has a place gets the duplicate message, not the full one (B-09 pinned) @legacy-only | passed | missing | regression | approved exception, approved-change (D-23); reviewer's approval 6227138410 on #203 |
| specs/F-03.01-booking.spec.ts :: [S-03.01.08] One active place per person › reloading the confirmation sends the booking again: the duplicate message, and nothing more is booked (D-17 pinned) @legacy-only | passed | missing | regression | approved exception, approved-change (D-17); reviewer's approval 6227036113 on #200 |
| specs/F-03.01-booking.spec.ts :: [S-03.01.08] One active place per person › reloading the confirmation shows the seminar list, and nothing more is booked @new-only | missing | passed | not run | approved exception, approved-change (D-17); reviewer's approval 6227036113 on #200 |
| specs/F-03.01-booking.spec.ts :: [S-03.01.09] Refusal when the seminar is full › a seminar the list shows as Full refuses a booking with the full message, shows the form again and sends no mail @new-only | missing | passed | not run | approved exception, approved-change (D-23); reviewer's approval 6227138410 on #203 |
| specs/F-03.01-booking.spec.ts :: [S-03.01.09] Refusal when the seminar is full › a seminar the list shows as Full still takes one more booking, and the next one is refused (B-09 pinned) @legacy-only | passed | missing | regression | approved exception, approved-change (D-23); reviewer's approval 6227138410 on #203 |
| specs/F-03.01-booking.spec.ts :: [S-03.01.09] Refusal when the seminar is full › cancelled bookings do not count: once a place is cancelled, the member refused past the capacity can book (B-09 pinned) @legacy-only | passed | missing | regression | approved exception, approved-change (D-23); reviewer's approval 6227138410 on #203 |
| specs/F-03.02-confirmation-mail.spec.ts :: [S-03.02.05] Form and headers of the confirmation mail › the envelope sender is the address in the configured sender @new-only | missing | passed | not run | approved exception, approved-change (D-19); reviewer's approval 6227036113 on #200 |
| specs/F-03.02-confirmation-mail.spec.ts :: [S-03.02.05] Form and headers of the confirmation mail › the envelope sender is the web server's own account, not the configured sender (D-19 pinned) @legacy-only | passed | missing | regression | approved exception, approved-change (D-19); reviewer's approval 6227036113 on #200 |
| specs/F-03.03-cancel.spec.ts :: [S-03.03.01] Open a booking from its cancel link › a link edited to the booking made just before finds no booking @new-only | missing | passed | not run | approved exception, legacy-bug (D-07); reviewer's approval 6219011271 on #161 |
| specs/F-03.03-cancel.spec.ts :: [S-03.03.01] Open a booking from its cancel link › a link edited to the booking made just before shows that booking and cancels it @legacy-only | passed | missing | regression | approved exception, legacy-bug (D-07); reviewer's approval 6219011271 on #161 |
| specs/F-03.03-cancel.spec.ts :: [S-03.03.02] Confirm the cancellation › a cancel form sent from another site cancels nothing @new-only | missing | passed | not run | approved exception, legacy-bug (D-06); reviewer's approval 6219011271 on #161 |
| specs/F-03.03-cancel.spec.ts :: [S-03.03.02] Confirm the cancellation › a cancel form sent from another site cancels the place @legacy-only | passed | missing | regression | approved exception, legacy-bug (D-06); reviewer's approval 6219011271 on #161 |
| specs/F-03.03-cancel.spec.ts :: [S-03.03.06] How the booking number of a cancel request is read › letters added after the number in the link still open the booking @legacy-only | passed | missing | regression | approved exception, legacy-bug (D-07); reviewer's approval 6219011271 on #161 |
| specs/F-03.03-cancel.spec.ts :: [S-03.03.06] How the booking number of a cancel request is read › letters added after the token in the link find no booking @new-only | missing | passed | not run | approved exception, legacy-bug (D-07); reviewer's approval 6219011271 on #161 |
| specs/F-04.03-every-page.spec.ts :: [S-04.03.04] What every response carries › every page carries a content security policy and forbids framing and content sniffing: the list, the sign-in form, a booking form, the cancel page and an unknown address @new-only | missing | passed | not run | approved exception, approved-change (D-02); reviewer's approval 6221186682 on #169 |
| specs/F-04.03-every-page.spec.ts :: [S-04.03.06] Meaning is carried by words, not only colour › the site icon answers at the browser's default icon address @new-only | missing | passed | not run | approved exception, approved-change (D-01); reviewer's approval 6218874561 on #158 |
| specs/F-04.03-every-page.spec.ts :: [S-04.03.10] Files in the web root that are not pages › answers Not Found for the schema, the README, the page parts and the reset script @new-only | missing | passed | not run | approved exception, legacy-bug (D-08); reviewer's approval 6218874561 on #158 |
| specs/F-04.03-every-page.spec.ts :: [S-04.03.10] Files in the web root that are not pages › hands the database schema, the README and the page parts to anyone (legacy pin of B-21) @legacy-only | passed | missing | regression | approved exception, legacy-bug (D-08); reviewer's approval 6218874561 on #158 |

## Per story

Class: **P** preserved; **N** not preserved: a criterion is held on the new side only, or differs by an
`approved-change` difference that no page can show (so it has no pin and no exception); **R** not preserved, a
`regression` difference (none at this run); **U** untested end to end. "Held by" names the level and file that holds the criteria not shown on both;
the statement and QR numbers lead to the tests in `docs/trace.md`.

| Story | Title | Class | Criteria not held on both applications, and what holds them |
|---|---|---|---|
| S-01.01.01 | Sign in with email address and password | N | AC3 numeric-looking passwords (D-09, `unobservable-fix`) and AC4 the recorded sign-in time: not shown on any page; `test/unit/password.test.ts`, `test/integration/sign-in.test.ts` (A2, A14) |
| S-01.01.02 | One message for every failed sign-in | N | AC3's equal response (status and timing) beyond the page: `test/integration/sign-in.test.ts`, `test/unit/password.test.ts` (A2) |
| S-01.01.03 | Go on to the page that asked for sign-in | P | — |
| S-01.01.04 | An account is locked for 15 minutes after five wrong passwords | N | AC3, AC4 need a 15-minute wait, AC5 the configuration: `test/unit/sign-in-rules.test.ts`, `test/integration/sign-in.test.ts`, `test/unit/config.test.ts` (A3) |
| S-01.01.05 | Wrong passwords keep counting until a successful sign-in | N | AC1, AC2 need a 15-minute wait: `test/integration/sign-in.test.ts` (A3). AC2 also differs: once a lock has ended the count starts again from zero (D-22, `approved-change`, the owner on #197); no spec waits out the lock, so there is no pin and no exception |
| S-01.01.06 | Attempts are limited only per existing account | N | AC1 "never limited" (only a dozen attempts are shown), AC3 the 15-minute repetition: `test/integration/sign-in-limit.test.ts` (A3, A4); AC2 differs by the floor's limit per client address and account address (D-03, `approved-change`; the key is DR-16's, the owner on #197), held by integration only |
| S-01.01.07 | Inactive accounts sign in like active ones | N | AC3 nothing reads the mark: `test/integration/sign-in.test.ts` |
| S-01.01.08 | Signing in while already signed in | N | AC4 a new session id: needs the cookie value; `test/integration/session.test.ts` (A5) |
| S-01.01.09 | Help for a forgotten password | N | AC2's "no staying signed in across browser sessions": `test/integration/session.test.ts` (A6) |
| S-01.01.10 | The sign-in form | N | AC5 opening counts no attempt: not visible; integration tests of sign-in. (The old bookmark `/login.php`, D-16's redirect, runs on both.) |
| S-01.01.11 | The destination after sign-in is not checked | N | Pins and new behaviour of B-01/B-02 are approved exceptions (D-05); AC1's `javascript:` and `//host` forms (the browser cannot load them) and AC4's list sent in the form: `test/unit/sign-in-rules.test.ts`, `test/integration/sign-in.test.ts` (A7) |
| S-01.02.01 | Sign out | N | AC2's ended session presented again: needs the cookie value; `test/integration/sign-out.test.ts` (A5) |
| S-01.03.01 | Every page shows who is signed in | N | AC3 the name as at sign-in and AC4 markup shown as text: need an account renamed by SQL; `test/integration/session.test.ts`, `test/integration/sign-in.test.ts` (A5) |
| S-01.03.02 | Booking requires sign-in and returns to the seminar | P | — |
| S-01.03.03 | A booking sent after the sign-in has ended loses the seminar | P | — |
| S-01.03.04 | How long a sign-in lasts | U | AC1 a cookie without expiry (not visible), AC2 the idle expiry of about 24 minutes, AC3: `test/integration/session.test.ts` (A6, QR-11) |
| S-02.01.01 | See which seminars are coming up | N | AC2's site-zone date boundary at midnight (the spec reads today's seminar at the hour it runs): `test/unit/time.test.ts`, `test/integration/list.test.ts` (QR-01, A26). (The old bookmark `/index.php`, D-16's redirect, runs on both.) |
| S-02.01.02 | Order of the list | N | AC3 byte order of titles: needs seminars legacy has no page to create; `test/integration/list.test.ts` |
| S-02.01.03 | What the list shows for each seminar | P | — |
| S-02.01.04 | Places left or Full | N | AC2's "1 left": `test/integration/list.test.ts`. AC1 is read on both by the booking and cancel specs; AC5 (a "Full" seminar takes one more) is legacy's B-09, now the approved pins and `@new-only` test of D-23 in F-03.01 [S-03.01.09] |
| S-02.01.05 | Go from the list to booking a seminar | N | AC1's "tomorrow's after 17:00" depends on the hour: `test/unit/time.test.ts`, `test/integration/booking.test.ts` |
| S-02.01.06 | No seminars coming up | U | Legacy always has coming seminars: `test/integration/list.test.ts` |
| S-03.01.01 | Booking needs a signed-in member of staff | P | — |
| S-03.01.02 | Booking page for an unknown seminar | N | AC4 (form's number over the address) and AC5 (cookie `id` first): dropped by DR-11, D-16 (now `approved-change`, the owner on #197); they need hand-made requests no person sends through the pages, so no pin and no exception; the new side reads the number from the path or the form only (`test/integration/legacy-addresses.test.ts`, `test/integration/booking.test.ts`, A25, A38) |
| S-03.01.03 | Seminar details on the booking page | N | AC2 line breaks and a description of "0": no seeded seminar has either; `test/integration/booking.test.ts`. (The old bookmark `/signup.php?id=`, D-16's redirect, runs on both.) |
| S-03.01.04 | Booking form | N | AC1's name as recorded now (no page renames an account): `test/integration/booking.test.ts`; the cross-site pin and new behaviour are approved exceptions (D-06) |
| S-03.01.05 | Booking closes at 17:00 the day before | N | AC1 the closing instant and AC3 a form left open past closing need the clock: `test/unit/time.test.ts`, `test/integration/booking.test.ts` |
| S-03.01.06 | Closing time when the day before is a clock-change day | U | `test/unit/time.test.ts` (QR-01) |
| S-03.01.07 | Dietary needs are kept with the booking | N | Trimming, the 200-byte cut (D-12, `unobservable-fix`) and a refused note not stored: the note is shown nowhere; `test/unit/booking-rules.test.ts`, `test/integration/booking.test.ts` (A13) |
| S-03.01.08 | One active place per person | P | — (AC3 runs on both on the seeded full seminar; its past-capacity variant is a D-23 pin; AC4, the reload, is D-17's approved pin and `@new-only` pair, `approved-change` since the owner's answer on #197) |
| S-03.01.09 | Refusal when the seminar is full | P | — by approved exceptions only: AC1, AC2 are legacy's B-09 (capacity + 1), pinned `@legacy-only` with the `@new-only` refusal at "Full" (D-23, `approved-change`, the owner on #197); AC3's legacy pin is an approved exception (D-23: the flow cannot be built from the seeded data on the new side), and the new side's AC3 is the integration test "[A10] does not count cancelled bookings" (`test/integration/booking.test.ts`). No test of this story now runs on both |
| S-03.01.10 | Waiting-list setting | N | AC2, AC3 the setting on: specs may not change legacy's settings; `test/integration/booking.test.ts` |
| S-03.01.11 | Place booked | N | AC1 the note and time stored: `test/integration/booking.test.ts`. AC4 (the reload) is D-17's approved exception pair in S-03.01.08 |
| S-03.01.12 | Bookings submitted at the same moment | U | Concurrency (D-11, `unobservable-fix`): `test/integration/booking.test.ts`, `test/unit/booking-unique-refusal.test.ts` (A9, A10, QR-09, QR-10) |
| S-03.01.13 | Session lost while the booking form is open | P | — (the lost note is read as the empty form) |
| S-03.02.01 | Who gets the confirmation mail | N | AC3 for a closed seminar (the closed page has no form; needs the clock): `test/integration/booking.test.ts` |
| S-03.02.02 | Content of the confirmation mail | N | AC4 details as at booking: `test/unit/confirmation-mail.test.ts`, `test/integration/booking.test.ts` |
| S-03.02.03 | Cancel link in the confirmation mail | N | AC3 built from the configured address, not `Host`: `test/integration/booking.test.ts` (A17, QR-17); AC2's sequential number is D-07 (approved exceptions) |
| S-03.02.04 | When the confirmation mail cannot be sent | U | `test/integration/booking-mail-failure.test.ts`, `test/integration/booking.test.ts` (A23, QR-06); AC2's wording differs (D-21, `approved-change`, the owner on #197) |
| S-03.02.05 | Form and headers of the confirmation mail | N | AC5 a non-ASCII subject: no seeded seminar has one; `test/unit/confirmation-mail.test.ts` (A29). AC4, the envelope sender, is D-19's approved pin and `@new-only` pair (`approved-change` since the owner's answer on #197) |
| S-03.03.01 | Open a booking from its cancel link | N | AC2 the name recorded on the booking: `test/integration/cancel.test.ts`; the edited-link pin and new behaviour are approved exceptions (D-07) |
| S-03.03.02 | Confirm the cancellation | N | AC3 kept, marked cancelled with the time: `test/integration/cancel.test.ts`; the cross-site pin and new behaviour are approved exceptions (D-06) |
| S-03.03.03 | Booking not found or already cancelled | N | AC4 a booking whose seminar no longer exists: `test/integration/cancel.test.ts` |
| S-03.03.04 | Cancelling at any time | U | `test/integration/cancel.test.ts` ("a booking can be cancelled after booking has closed, on the day and after the seminar") |
| S-03.03.05 | Book again after cancelling | P | — |
| S-03.03.06 | How the booking number of a cancel request is read | N | AC3 form over address and cookie `id` first: dropped by DR-11, D-16 (now `approved-change`, the owner on #197), no pin and no exception; AC2 a submission naming the booking by address alone: hand-made request, `test/integration/cancel.test.ts`; AC1's leading digits are D-07 (approved exceptions) |
| S-04.01.01 | Site name shown on every page | N | AC3 a change on the next load, AC4 missing: `test/integration/list.test.ts`, `test/integration/failures.test.ts` |
| S-04.01.02 | Contact address shown in the footer and the sign-in help | N | AC1's "not a mail link" is not read; AC3 read per request, missing: integration tests of the pages |
| S-04.01.03 | Sender of the confirmation mail comes from a setting | U | AC1 read on both by F-03.02's mail specs; AC2, AC4: `test/unit/confirmation-mail.test.ts`, `test/integration/booking.test.ts` |
| S-04.01.04 | One site time zone governs every date | N | AC2–AC5 (missing, storage, lockout time, unknown zone): `test/unit/time.test.ts`, `test/integration/sign-in-limit.test.ts` (QR-01) |
| S-04.01.05 | Waiting-list switch has no working effect | N | AC3, AC4 change a setting: `test/integration/booking.test.ts`. AC2's full message is read on both by F-03.01 [S-03.01.10] (on legacy past the capacity, on the new application at it, D-23) |
| S-04.01.06 | Cancel link address comes from the configured site address | U | `test/integration/booking.test.ts` (A17, QR-17); the link's form is read on both by F-03.02 |
| S-04.01.07 | Sign-in lockout limits are set in the configuration file | U | `test/unit/config.test.ts`, `test/integration/sign-in-limit.test.ts`; the shipped 5 attempts are read on both by F-01.01 |
| S-04.01.08 | Booking closing hour is set in the configuration file | N | AC1 the configuration file, AC2 with another hour: `test/unit/time.test.ts`, `test/unit/config.test.ts` |
| S-04.01.09 | Debug switch shows the database error text | U | `test/integration/failures.test.ts` (QR-05, A21); D-20 (`regression`, recommended) |
| S-04.01.10 | Database location and server prerequisites | U | The README's set-up steps and `test/unit/config.test.ts`; the new application's prerequisites differ by design |
| S-04.02.01 | Add a seminar | U | Administrator's SQL: `test/integration/administration.test.ts`; D-18 (`regression`, agreed #138) |
| S-04.02.02 | Change or remove a seminar | U | `test/integration/administration.test.ts`; D-18 |
| S-04.02.03 | Add an account | U | `test/integration/administration.test.ts`, `test/integration/set-password.test.ts`; AC3 is read on both by F-01.01 |
| S-04.02.04 | Change a setting | U | `test/integration/administration.test.ts`; the shipped values are read on both by F-04.01 |
| S-04.02.05 | Clear a lockout | U | `test/integration/administration.test.ts`, `test/integration/sign-in-limit.test.ts`; AC3 is read on both by F-01.01's lock specs |
| S-04.02.06 | Marking an account inactive has no effect | U | `test/integration/sign-in.test.ts`; AC2 is read on both by F-01.01 |
| S-04.02.07 | Find out who has booked | U | `test/integration/booking.test.ts`, `test/integration/cancel.test.ts` (QR-03, QR-04); the list naming no booker is read on both by F-02.01 |
| S-04.03.01 | Database cannot be opened | U | `test/integration/failures.test.ts` (QR-05, QR-21, A21) |
| S-04.03.02 | Any other failure cuts the page off | U | `test/integration/failures.test.ts` (QR-07, A22; D-13, `unobservable-fix`) |
| S-04.03.03 | Page title format | N | AC3's booked and refused outcomes: the booking specs read no browser title there; `test/integration/booking.test.ts` (A25) |
| S-04.03.04 | What every response carries | N | Headers and cookie flags are read by no page: the new-only header test (approved exception, D-02), `test/integration/headers.test.ts` (A18, QR-20), `test/integration/session.test.ts` (A6; D-14) |
| S-04.03.05 | The application keeps no log | U | `test/integration/booking.test.ts`, `test/integration/cancel.test.ts` (QR-08, A19), `test/integration/housekeeping.test.ts` |
| S-04.03.06 | Meaning is carried by words, not only colour | N | AC4's "the pages use no images" has no test: the every-page spec fails on an image that does not load (`e2e/drivers/web.ts`), not on an image that does; a page that gained a working image would pass. AC1–AC3 run on both; the site icon is the approved exception D-01. Counted P at stage 10; corrected after the reviewer's review of #212 |
| S-04.03.07 | Accessibility as the pages have it | N | AC3 no page language, no live regions: not read by the page reader |
| S-04.03.08 | Reset a test copy | N | AC2–AC4: the sample-data script, `test/integration/sample-data.test.ts` |
| S-04.03.09 | What the sample data contains | N | Plain-text passwords, past seminars' rows, the cancelled booking, numbering, settings: `test/integration/sample-data.test.ts` |
| S-04.03.10 | Files in the web root that are not pages | P | — (the pins and new behaviour are approved exceptions, D-08) |
| S-04.03.11 | Account removed while its holder is signed in | U | `test/integration/booking.test.ts` ("for an account removed by SQL while signed in…") |

## Stale exceptions

None: all 27 entries of `e2e/parity-exceptions.yaml` matched a test of this run, and `e2e/pending-allowed.yaml` has
no entries, so none of it is stale either.

## What parity cannot cover

Parity shows only what a person can do and read on both applications' pages and in the mail catcher. It cannot
reach what legacy's pages never show or let a person cause: waits of 15 or 24 minutes, the clock at a given hour or
on a clock-change day, settings and administrator's SQL, simultaneous submissions, storage, logging, failures of the
database or the mail relay, response headers and cookie flags. Those criteria are held on the new side by the unit
and integration tests named above, and by the statements of `docs/system-design.md` §10 ("Test strategy, and what
parity cannot cover") with their tests in `docs/trace.md`; they are not counted as preserved here.
Nor can it show an `approved-change` difference that only such a criterion reveals: D-16's dropped cookie and form
precedence for the seminar and booking number (hand-made requests), D-21's wording when the mail relay fails, D-22's
count after a lock has ended (a 15-minute wait), and the key of D-03's limit; these have no pin and no exception, and
their stories are counted as not preserved or untested above.
