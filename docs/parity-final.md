# Parity, final (stage 10)

- **True at:** commit `ba034ed` (PR #176), whose code is `main` at `bb3ac3f`; the only change on top is this file.
- **Computed from:** GitHub Actions run 47833326729 (`pull_request`, label `parity-full`, head
  `ba034ed92353e3b9de30bf01beebf75b9152adc4`): `e2e-full (1)`, the whole new-target suite, 13:41:54Z–13:46:31Z,
  success; `parity-legacy (1)`, the whole legacy suite (pending specs included), 13:43:24Z–13:48:25Z, success;
  `parity`, the comparison, 13:48:27Z–13:49:05Z, success. The JUnit reports of the two suite jobs were also compared
  locally with the same tool and the same exceptions file; the figures below are from them.
- **One reviewer:** the second reviewer (Astra) is unavailable (usage limit; `docs/second-reviewer-log.md`).

## What "preserved" counts

The brief's definition, applied here: **a story is preserved only when every acceptance criterion has a test that ran
on both applications and passed, or an approved exception.** The comparison tool's own "preserved" is per story from
test results ("74 in scope · 52 tested · 52 preserved · 22 untested"); it does not know which criteria a story's tests
hold, so it is not used for the count below. Each story was read criterion by criterion against
`requirements/requirements.json` and `e2e/COVERAGE.md`. A criterion held only by unit, integration or new-only tests
does not count as preserved, however well the new application is tested there.

## Totals

**Tests** (legacy report 149 tests, new report 148; 0 failed, 0 skipped, 0 retried or flaky in either report):

| Class | Tests |
|---|---|
| parity (passed on both) | 138 |
| regression, approved exception (`@legacy-only` pins of fixed legacy bugs) | 9 |
| not run on legacy, approved exception (`@new-only`) | 10 |
| pending (legacy pins outside the comparison, #160) | 2 |
| divergence | 0 |
| broken | 0 |
| **total** | **159** |

All 19 exception entries were used by this run; the comparison lists no stale exception.

**Stories** (74 in the build scope):

| Class | Stories |
|---|---|
| preserved | 10 |
| not preserved: one or more criteria held on the new side only | 38 |
| not preserved: a criterion is a `regression` difference | 4 |
| untested end to end: no test of the story's own runs in the comparison | 22 |

No story is not preserved because a test failed: every story outside "preserved" is there because a criterion cannot
be shown from legacy's pages (and so is held on the new side only), or because the operator directed a difference the
brief's kinds do not cover (D-16, D-17, D-19; question #160).

## Triage of every result that is not parity

Every regression and not-run result has an approved exception entry in `e2e/parity-exceptions.yaml`, approved by the
reviewer (its `approval` URL); the kinds and differences are in `docs/differences.md`. The two pending pins are the
legacy behaviour of D-17 and D-19, listed as `regression` there; the operator was asked how to count them on #160 and
has not answered, so they stay outside the comparison and their criteria count as not preserved (the fallback
stated on #160).

| Test | legacy | new | Class | Decision |
|---|---|---|---|---|
| pending/F-03.01-booking.spec.ts :: [S-03.01.08] One active place per person › reloading the confirmation sends the booking again: the duplicate message, and nothing more is booked | passed | missing | **pending** | approved exception, no |
| pending/F-03.02-confirmation-mail.spec.ts :: [S-03.02.05] Form and headers of the confirmation mail › the envelope sender is the web server's own account, not the configured sender | passed | missing | **pending** | approved exception, no |
| specs/F-01.01-sign-in.spec.ts :: [S-01.01.01] Sign in with email address and password › a sign-in form submitted from another site's page signs nobody in @new-only | missing | passed | not run | approved exception, legacy-bug (D-06) |
| specs/F-01.01-sign-in.spec.ts :: [S-01.01.01] Sign in with email address and password › a sign-in form submitted from another site's page signs the person in (B-06 pinned) @legacy-only | passed | missing | regression | approved exception, legacy-bug (D-06) |
| specs/F-01.01-sign-in.spec.ts :: [S-01.01.11] The destination after sign-in is not checked › a destination containing a line break leads to the seminar list, signed in @new-only | missing | passed | not run | approved exception, legacy-bug (D-05) |
| specs/F-01.01-sign-in.spec.ts :: [S-01.01.11] The destination after sign-in is not checked › a destination containing a line break leaves the person signed in, on an empty page (B-02 pinned) @legacy-only | passed | missing | regression | approved exception, legacy-bug (D-05) |
| specs/F-01.01-sign-in.spec.ts :: [S-01.01.11] The destination after sign-in is not checked › a destination on another site is followed as given (B-01 pinned) @legacy-only | passed | missing | regression | approved exception, legacy-bug (D-05) |
| specs/F-01.01-sign-in.spec.ts :: [S-01.01.11] The destination after sign-in is not checked › a destination on another site written without its scheme is followed as given (B-01 pinned) @legacy-only | passed | missing | regression | approved exception, legacy-bug (D-05) |
| specs/F-01.01-sign-in.spec.ts :: [S-01.01.11] The destination after sign-in is not checked › a destination on another site, with or without its scheme or with a space before it, leads to the seminar list instead @new-only | missing | passed | not run | approved exception, legacy-bug (D-05) |
| specs/F-03.01-booking.spec.ts :: [S-03.01.04] Booking form › a booking form sent from another site while the member is signed in books a place @legacy-only | passed | missing | regression | approved exception, legacy-bug (D-06) |
| specs/F-03.01-booking.spec.ts :: [S-03.01.04] Booking form › a booking form sent from another site while the member is signed in books nothing @new-only | missing | passed | not run | approved exception, legacy-bug (D-06) |
| specs/F-03.03-cancel.spec.ts :: [S-03.03.01] Open a booking from its cancel link › a link edited to the booking made just before finds no booking @new-only | missing | passed | not run | approved exception, legacy-bug (D-07) |
| specs/F-03.03-cancel.spec.ts :: [S-03.03.01] Open a booking from its cancel link › a link edited to the booking made just before shows that booking and cancels it @legacy-only | passed | missing | regression | approved exception, legacy-bug (D-07) |
| specs/F-03.03-cancel.spec.ts :: [S-03.03.02] Confirm the cancellation › a cancel form sent from another site cancels nothing @new-only | missing | passed | not run | approved exception, legacy-bug (D-06) |
| specs/F-03.03-cancel.spec.ts :: [S-03.03.02] Confirm the cancellation › a cancel form sent from another site cancels the place @legacy-only | passed | missing | regression | approved exception, legacy-bug (D-06) |
| specs/F-03.03-cancel.spec.ts :: [S-03.03.06] How the booking number of a cancel request is read › letters added after the number in the link still open the booking @legacy-only | passed | missing | regression | approved exception, legacy-bug (D-07) |
| specs/F-03.03-cancel.spec.ts :: [S-03.03.06] How the booking number of a cancel request is read › letters added after the token in the link find no booking @new-only | missing | passed | not run | approved exception, legacy-bug (D-07) |
| specs/F-04.03-every-page.spec.ts :: [S-04.03.04] What every response carries › every page carries a content security policy and forbids framing and content sniffing: the list, the sign-in form, a booking form, the cancel page and an unknown address @new-only | missing | passed | not run | approved exception, approved-change (D-02) |
| specs/F-04.03-every-page.spec.ts :: [S-04.03.06] Meaning is carried by words, not only colour › the site icon answers at the browser's default icon address @new-only | missing | passed | not run | approved exception, approved-change (D-01) |
| specs/F-04.03-every-page.spec.ts :: [S-04.03.10] Files in the web root that are not pages › answers Not Found for the schema, the README, the page parts and the reset script @new-only | missing | passed | not run | approved exception, legacy-bug (D-08) |
| specs/F-04.03-every-page.spec.ts :: [S-04.03.10] Files in the web root that are not pages › hands the database schema, the README and the page parts to anyone (legacy pin of B-21) @legacy-only | passed | missing | regression | approved exception, legacy-bug (D-08) |

## Per story

Class: **P** preserved; **N** not preserved, held on the new side only; **R** not preserved, a `regression`
difference; **U** untested end to end. "Held by" names the level and file that holds the criteria not shown on both;
the statement and QR numbers lead to the tests in `docs/trace.md`.

| Story | Title | Class | Criteria not held on both applications, and what holds them |
|---|---|---|---|
| S-01.01.01 | Sign in with email address and password | N | AC3 numeric-looking passwords (D-09, `unobservable-fix`) and AC4 the recorded sign-in time: not shown on any page; `test/unit/password.test.ts`, `test/integration/sign-in.test.ts` (A2, A14) |
| S-01.01.02 | One message for every failed sign-in | N | AC3's equal response (status and timing) beyond the page: `test/integration/sign-in.test.ts`, `test/unit/password.test.ts` (A2) |
| S-01.01.03 | Go on to the page that asked for sign-in | P | — |
| S-01.01.04 | An account is locked for 15 minutes after five wrong passwords | N | AC3, AC4 need a 15-minute wait, AC5 the configuration: `test/unit/sign-in-rules.test.ts`, `test/integration/sign-in-limit.test.ts` (A3) |
| S-01.01.05 | Wrong passwords keep counting until a successful sign-in | N | AC1, AC2 need a 15-minute wait: `test/integration/sign-in-limit.test.ts` (A3) |
| S-01.01.06 | Attempts are limited only per existing account | N | AC1 "never limited" (only a dozen attempts are shown), AC3 the 15-minute repetition: `test/integration/sign-in-limit.test.ts` (A3, A4); AC2 differs by the floor's per-address limit (D-03, `approved-change`) |
| S-01.01.07 | Inactive accounts sign in like active ones | N | AC3 nothing reads the mark: `test/integration/sign-in.test.ts` |
| S-01.01.08 | Signing in while already signed in | N | AC4 a new session id: needs the cookie value; `test/integration/session.test.ts` (A5) |
| S-01.01.09 | Help for a forgotten password | N | AC2's "no staying signed in across browser sessions": `test/integration/session.test.ts` (A6) |
| S-01.01.10 | The sign-in form | N | AC5 opening counts no attempt: `test/integration/sign-in-limit.test.ts` |
| S-01.01.11 | The destination after sign-in is not checked | N | Pins and new behaviour of B-01/B-02 are approved exceptions (D-05); AC1's `javascript:` and `//host` forms (the browser cannot load them) and AC4's list sent in the form: `test/unit/sign-in-rules.test.ts`, `test/integration/sign-in.test.ts` (A7) |
| S-01.02.01 | Sign out | N | AC2's ended session presented again: needs the cookie value; `test/integration/sign-out.test.ts` (A5) |
| S-01.03.01 | Every page shows who is signed in | N | AC3 the name as at sign-in and AC4 markup shown as text: need an account renamed by SQL; `test/integration/session.test.ts`, `test/integration/sign-in.test.ts` (A5) |
| S-01.03.02 | Booking requires sign-in and returns to the seminar | P | — |
| S-01.03.03 | A booking sent after the sign-in has ended loses the seminar | P | — |
| S-01.03.04 | How long a sign-in lasts | U | AC1 a cookie without expiry (not visible), AC2 the idle expiry of about 24 minutes, AC3: `test/integration/session.test.ts` (A6, QR-11) |
| S-02.01.01 | See which seminars are coming up | N | AC2's site-zone date boundary at midnight (the spec reads today's seminar at the hour it runs): `test/unit/time.test.ts`, `test/integration/list.test.ts` (QR-01, A26) |
| S-02.01.02 | Order of the list | N | AC3 byte order of titles: needs seminars legacy has no page to create; `test/integration/list.test.ts` |
| S-02.01.03 | What the list shows for each seminar | P | — |
| S-02.01.04 | Places left or Full | N | AC2's "1 left": `test/integration/list.test.ts`; AC1 and AC5 are read on both by the booking and cancel specs |
| S-02.01.05 | Go from the list to booking a seminar | N | AC1's "tomorrow's after 17:00" depends on the hour: `test/unit/time.test.ts`, `test/integration/booking.test.ts` |
| S-02.01.06 | No seminars coming up | U | Legacy always has coming seminars: `test/integration/list.test.ts` |
| S-03.01.01 | Booking needs a signed-in member of staff | P | — |
| S-03.01.02 | Booking page for an unknown seminar | R | AC4 (form's number over the address) and AC5 (cookie `id` first): dropped by DR-11, D-16 (`regression`, operator-directed); need hand-made requests, no test |
| S-03.01.03 | Seminar details on the booking page | N | AC2 line breaks and a description of "0": no seeded seminar has either; `test/integration/booking.test.ts` |
| S-03.01.04 | Booking form | N | AC1's name as recorded now (no page renames an account): `test/integration/booking.test.ts`; the cross-site pin and new behaviour are approved exceptions (D-06) |
| S-03.01.05 | Booking closes at 17:00 the day before | N | AC1 the closing instant and AC3 a form left open past closing need the clock: `test/unit/time.test.ts`, `test/integration/booking.test.ts` |
| S-03.01.06 | Closing time when the day before is a clock-change day | U | `test/unit/time.test.ts` (QR-01) |
| S-03.01.07 | Dietary needs are kept with the booking | N | Trimming, the 200-byte cut (D-12, `unobservable-fix`) and a refused note not stored: the note is shown nowhere; `test/unit/booking-rules.test.ts`, `test/integration/booking.test.ts` (A13) |
| S-03.01.08 | One active place per person | R | AC4 reloading the confirmation: D-17 (`regression`, operator-directed); its legacy pin is pending (#160) |
| S-03.01.09 | Refusal when the seminar is full | P | — |
| S-03.01.10 | Waiting-list setting | N | AC2, AC3 the setting on: specs may not change legacy's settings; `test/integration/booking.test.ts` |
| S-03.01.11 | Place booked | N | AC1 the note and time stored: `test/integration/booking.test.ts` |
| S-03.01.12 | Bookings submitted at the same moment | U | Concurrency (D-11, `unobservable-fix`): `test/integration/booking.test.ts`, `test/unit/booking-unique-refusal.test.ts` (A9, A10, QR-09, QR-10) |
| S-03.01.13 | Session lost while the booking form is open | P | — (the lost note is read as the empty form) |
| S-03.02.01 | Who gets the confirmation mail | N | AC3 for a closed seminar (the closed page has no form; needs the clock): `test/integration/booking.test.ts` |
| S-03.02.02 | Content of the confirmation mail | N | AC4 details as at booking: `test/unit/confirmation-mail.test.ts`, `test/integration/booking.test.ts` |
| S-03.02.03 | Cancel link in the confirmation mail | N | AC3 built from the configured address, not `Host`: `test/integration/booking.test.ts` (A17, QR-17); AC2's sequential number is D-07 (approved exceptions) |
| S-03.02.04 | When the confirmation mail cannot be sent | U | `test/integration/booking-mail-failure.test.ts` (QR-06) |
| S-03.02.05 | Form and headers of the confirmation mail | R | AC4 the envelope sender: D-19 (`regression`, operator-agreed, #139); its legacy pin is pending (#160). AC5 a non-ASCII subject: `test/unit/confirmation-mail.test.ts` |
| S-03.03.01 | Open a booking from its cancel link | N | AC2 the name recorded on the booking: `test/integration/cancel.test.ts`; the edited-link pin and new behaviour are approved exceptions (D-07) |
| S-03.03.02 | Confirm the cancellation | N | AC3 kept, marked cancelled with the time: `test/integration/cancel.test.ts`; the cross-site pin and new behaviour are approved exceptions (D-06) |
| S-03.03.03 | Booking not found or already cancelled | N | AC4 a booking whose seminar no longer exists: `test/integration/cancel.test.ts` |
| S-03.03.04 | Cancelling at any time | U | `test/integration/cancel.test.ts` ("a booking can be cancelled after booking has closed, on the day and after the seminar") |
| S-03.03.05 | Book again after cancelling | P | — |
| S-03.03.06 | How the booking number of a cancel request is read | R | AC3 form over address and cookie `id` first: dropped by DR-11, D-16 (`regression`); AC2 a submission naming the booking by address alone: hand-made request, `test/integration/cancel.test.ts`; AC1's leading digits are D-07 (approved exceptions) |
| S-04.01.01 | Site name shown on every page | N | AC3 a change on the next load, AC4 missing: `test/integration/list.test.ts`, `test/integration/failures.test.ts` |
| S-04.01.02 | Contact address shown in the footer and the sign-in help | N | AC1's "not a mail link" is not read; AC3 read per request, missing: integration tests of the pages |
| S-04.01.03 | Sender of the confirmation mail comes from a setting | U | AC1 read on both by F-03.02's mail specs; AC2, AC4: `test/unit/confirmation-mail.test.ts`, `test/integration/booking.test.ts` |
| S-04.01.04 | One site time zone governs every date | N | AC2–AC5 (missing, storage, lockout time, unknown zone): `test/unit/time.test.ts`, `test/integration/sign-in-limit.test.ts` (QR-01) |
| S-04.01.05 | Waiting-list switch has no working effect | N | AC3, AC4 change a setting: `test/integration/booking.test.ts` |
| S-04.01.06 | Cancel link address comes from the configured site address | U | `test/integration/booking.test.ts` (A17, QR-17); the link's form is read on both by F-03.02 |
| S-04.01.07 | Sign-in lockout limits are set in the configuration file | U | `test/unit/config.test.ts`, `test/integration/sign-in-limit.test.ts`; the shipped 5 attempts are read on both by F-01.01 |
| S-04.01.08 | Booking closing hour is set in the configuration file | N | AC1 the configuration file, AC2 with another hour: `test/unit/time.test.ts`, `test/unit/config.test.ts` |
| S-04.01.09 | Debug switch shows the database error text | U | `test/integration/failures.test.ts` (QR-05, A21); D-20 (`regression`, recommended) |
| S-04.01.10 | Database location and server prerequisites | U | The README (stage 11) and `test/unit/config.test.ts`; the new application's prerequisites differ by design |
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
| S-04.03.06 | Meaning is carried by words, not only colour | P | — (the site icon is the approved exception D-01) |
| S-04.03.07 | Accessibility as the pages have it | N | AC3 no page language, no live regions: not read by the page reader |
| S-04.03.08 | Reset a test copy | N | AC2–AC4: the sample-data script, `test/integration/sample-data.test.ts` |
| S-04.03.09 | What the sample data contains | N | Plain-text passwords, past seminars' rows, the cancelled booking, numbering, settings: `test/integration/sample-data.test.ts` |
| S-04.03.10 | Files in the web root that are not pages | P | — (the pins and new behaviour are approved exceptions, D-08) |
| S-04.03.11 | Account removed while its holder is signed in | U | `test/integration/booking.test.ts` ("for an account removed by SQL while signed in…") |

## Stale exceptions

None: all 19 entries of `e2e/parity-exceptions.yaml` matched a test of this run.

## What parity cannot cover

Parity shows only what a person can do and read on both applications' pages and in the mail catcher. It cannot
reach what legacy's pages never show or let a person cause: waits of 15 or 24 minutes, the clock at a given hour or
on a clock-change day, settings and administrator's SQL, simultaneous submissions, storage, logging, failures of the
database or the mail relay, response headers and cookie flags. Those criteria are held on the new side by the unit
and integration tests named above, and by the statements of `docs/system-design.md` §10 ("Test strategy, and what
parity cannot cover") with their tests in `docs/trace.md`; they are not counted as preserved here.
