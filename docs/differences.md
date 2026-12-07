# Differences from legacy

Every way the new application differs from legacy that a person could observe, or that the design fixes, listed once,
with its item and its kind. The kinds are the brief's: `approved-change`, `legacy-bug`, `unobservable-fix`,
`one-side-only`; anything else is a `regression`, listed with a recommendation for the owner. The tests the comparison
excuses are in `e2e/parity-exceptions.yaml`, each naming one test and the entry here it belongs to.

Sources: `docs/system-design.md` sections 7, 8 and 14 (approved on PR #141), `docs/quality-requirements.md`.
**Status:** written before the work items; each entry says which work item builds it, and the work item adds its
tests and exceptions. True at the commit that last changed this file.

## approved-change: the operator's floor, the new look and the owner's decisions

| Id | Difference | Item | Built by | Tests |
|---|---|---|---|---|
| D-01 | The new look: one stylesheet (Pico CSS, classless, its default light theme), no legacy images or colours; wording, fields, steps and outcomes as legacy. Where legacy uses colour (red "Full", red errors, green confirmations, grey notes) the words already say it. | Appearance (brief); DR-13; QR-23 | every page; W7 checks no stylesheet or image request fails | QR-23 |
| D-02 | Every response carries a content security policy, forbids framing and content sniffing, and is marked not to be stored; legacy sends none of these headers. | QR-20; B-20; A18 | scaffold (#144) and every page | A18 |
| D-03 | Repeated sign-in attempts from one network address are limited (DR-10's figures), besides legacy's per-account lock; past the limit every attempt from that address gets the one failure message. Legacy has no limit by address (S-01.01.06 AC2). | QR-14; DR-10 | W3 | QR-14 |
| D-04 | A health address (`/health`) answers 200 or 503 naming its checks; legacy has none. The application also warns at start when the mail relay offers authentication and no credentials are configured (A24). | QR-21; A20; A24 | W7b (sem1-03q) | QR-21; `test/integration/health.test.ts` |
| D-16 | New addresses without `.php` (`/`, `/sign-in`, `/sign-out`, `/seminars/<number>`, `/bookings`, `/cancel?token=`). Legacy's three page addresses redirect permanently (301, for GET and HEAD) to the new ones: `/index.php` to the list, `/login.php` to the sign-in page with its query (and so its `next`) carried, `/signup.php?id=` to that seminar's booking page; the address bar then shows the new address. Legacy's old cancel links (`/cancel.php?id=`), its sign-out address and its other files answer "not found", and a form sent to an old address is not redirected (it gets the 405 failure page). The seminar number is read from the path (booking page) or the form (submission) only, so legacy's `id` cookie and its form-over-address precedence no longer apply (S-03.01.02 AC4, AC5). | The operator on PR #141: "don't keep the legacy .php in the urls" (DR-11); the owner on #197 (item 4, #196; https://github.com/schraj/sem-1-app/issues/197#issuecomment-7489817736): "yes, permanent redirects from the three page addresses (list, sign-in, booking page). Old cancel links: leave as they are." (DR-15, A38) | W2-W6 (the addresses); answers round, sem1-e12 (the redirects) | A38; `test/integration/legacy-addresses.test.ts`; the "old bookmark" tests in F-01.01, F-02.01, F-03.01 (both applications) |
| D-17 | Once a page has loaded, reloading a booking, cancel or sign-in result sends a GET instead of the form again: a booking result reloads as the seminar list (legacy repeats the attempt: "You already have a place on this seminar."), a cancel result reloads as "could not be found" (as legacy's second confirmation), a refused sign-in reloads as the form with its destination and no message (legacy counts another attempt). Nothing is booked, cancelled or counted by the reload. | Directed by the operator on PR #141 ("Let's use react router.", DR-02, spike S4); approved by the owner on #197 (https://github.com/schraj/sem-1-app/issues/197#issuecomment-7489817736): "count both as `approved-change`. I do not want legacy's reload back." (#160) | W3, W5, W6 (DR-02) | `e2e/specs/F-03.01-booking.spec.ts` [S-03.01.08]: the legacy pin "…(D-17 pinned) @legacy-only" and "reloading the confirmation shows the seminar list, and nothing more is booked @new-only" (A25, A31) |
| D-19 | The mail's envelope sender is the configured sender (the address inside the sender setting), not the web server's account. | #139 (agreed by the operator); approved by the owner on #197 (https://github.com/schraj/sem-1-app/issues/197#issuecomment-7489817736): "count both as `approved-change`." (#160) | W5 | `e2e/specs/F-03.02-confirmation-mail.spec.ts` [S-03.02.05]: the legacy pin "…(D-19 pinned) @legacy-only" and "the envelope sender is the address in the configured sender @new-only"; `test/unit/confirmation-mail.test.ts`, `test/integration/booking.test.ts` (A29) |
| D-21 | When the confirmation mail could not be handed to the relay (unreachable, refused, or no answer within DR-07's time limits), the booking result page says "Thank you, your place is booked. The confirmation could not be sent to <email>." instead of legacy's "… A confirmation has been sent to <email>.". The booking still stands, the failure is logged, nothing is retried, and no other way to cancel is added. When the mail is sent, the page is legacy's. Legacy cannot show a relay failure from its pages, so this is held by integration tests, not a parity spec. | B-11 (#184, #190); the owner on #197 (https://github.com/schraj/sem-1-app/issues/197#issuecomment-7489817736): "change the wording of the page when sending fails, so it does not say a confirmation was sent. No other way to cancel in this build."; A23, QR-06 | answers round (sem1-e3w) | A23, QR-06; `test/integration/booking-mail-failure.test.ts`, `test/integration/booking.test.ts` |
| D-23 | A seminar refuses bookings once its active bookings have reached its capacity, with legacy's full message ("Sorry, this seminar is full.") and the form again; legacy refused only when they already exceeded it, so a seminar the list showed as "Full" took one more booking (capacity + 1). The list's "Full" is unchanged (it already meant taken ≥ capacity). With the waiting-list setting on, the error page now comes at the capacity too. | B-09 (#27); the owner on #197, item 7: "fix it. A seminar refuses bookings once its capacity is reached." (https://github.com/schraj/sem-1-app/issues/197#issuecomment-7489817736); A10; QR-10 | answers round (sem1-2ld) | A10; QR-10; F-03.01 `@legacy-only` pins and the `@new-only` refusal at "Full" (`e2e/parity-exceptions.yaml`) |

## legacy-bug: defects fixed, each with a legacy pin and a test of the new behaviour

| Id | Difference | Item | Built by |
|---|---|---|---|
| D-05 | The destination after sign-in is checked: only a path on this site is followed; another site's address, `//host/…`, a `javascript:` address, or a destination with a control character (a line break) or a space at either end goes to the seminar list instead. Legacy's other outcomes are kept: it is still read from a `next` cookie, the form or the address, an empty destination still redirects to the empty address and a list to `Array`. | B-01, B-02; A7 | W3 |
| D-06 | A form submitted from another site (sign-in, booking, cancelling) is refused with a plain-text 403 and changes nothing. Signing out from another site still works, as legacy (B-06 for sign-out is kept). | B-06 (sign-in), B-16; A8; QR-24 | W3 (the check), W5, W6 |
| D-07 | The cancel link carries an unguessable token instead of the booking number; a booking cannot be opened or cancelled by guessing or editing a number, and a link with characters added to it no longer opens the booking (legacy read the number by its leading digits). | B-08; A11 | W5 (the link), W6 |
| D-08 | Files that are not pages (the schema, the README, the include and configuration files, the reset script) are not served: they answer "not found". | B-21; design 6.1 | W7 |

## unobservable-fix: defects established from the legacy code, not showable from its pages

Each needs the reviewer's agreement on its work item before merge.

| Id | Difference | Item, and where legacy shows it in code (at `cd6344d`) | Built by |
|---|---|---|---|
| D-09 | Passwords are stored only as a salted slow hash and compared as text; a numeric-looking password no longer matches another numeric form. | B-03, B-04; QR-22; A2, A14; `login.php:21`, `setup/schema.sql:9`, `setup/reset.php:51-53`; the reviewer agreed on #150 (review 6217882053) | W1, W3 |
| D-10 | An account whose stored address has capital letters can sign in (the address typed is matched without regard to ASCII case; an exact match is preferred). | B-05; A2; `login.php:8-14` | W3 |
| D-11 | At most one active booking per member and seminar, also for submissions at the same moment, and the capacity rule (A10; capacity + 1 as legacy at first, the capacity itself since D-23) is not exceeded by simultaneous bookings. | B-10; QR-09, QR-10; A9, A10; `signup.php:23-27`, `:30-34`, `:45-48`, `setup/schema.sql:29-37` | W5 |
| D-12 | A dietary note is cut to 200 bytes without splitting a character. | B-14; QR-02; A13; `signup.php:21` | W5 |
| D-13 | An unexpected failure answers with status 500 and a complete page saying the request could not be completed. Legacy has two outcomes: a failure before any output (the waiting-list insert, before the page header is included) answers 500 with an empty body, since PHP runs with `display_errors = Off`; a failure after output has begun leaves the page cut off with status 200. | B-19; QR-07; A22; `includes/common.php:8` (errors raised as exceptions that no page catches), `signup.php:36-37` (an insert into a table the schema lacks), `setup/schema.sql:1-37`, `signup.php:68` (the header is included after it); the legacy environment's `php.ini:2` (`schraj/seminars-legacy-env` at `15e3636`: `display_errors = Off`); R-200, R-301; the reviewer agreed on #158 (review 6218707612) | W7 |
| D-14 | The session cookie is HttpOnly and SameSite=Lax (and Secure behind https). | B-20 (cookie flags); A6; QR-24 | scaffold (#144) |
| D-15 | Control characters in the sender setting cannot add mail headers. | A29; `signup.php:59-61` (the setting is written into the headers as stored, and `mail()` cleans only To and Subject) | W5 |

## one-side-only

None yet. A spec that only one application can run is listed here with its reason by the work item that adds it.

## regression: directed by the operator or recommended, for the owner to decide

| Id | Difference | Why | Recommendation |
|---|---|---|---|
| D-18 | The administrator's SQL differs: the seminar date is a date column, times are timestamps instead of epoch numbers, `password_hash` is set by the password script, optional text is empty text instead of `NULL`. | #138 (agreed by the operator). | Keep; the README's administration commands are rewritten for it. |
| D-20 | With debug on and the database unreachable, the error text before the sentence is shown as text: markup in it is escaped, never run; legacy echoes it raw (`includes/common.php:11`). | A21; built by W7. Markup can reach that text only through the application's own configuration, so it is not a legacy defect under the brief's rule (the reviewer, #158 review 6218874561). | Keep: escaping is what React does by default, and echoing raw text into a page would be a hazard with no user benefit. |
