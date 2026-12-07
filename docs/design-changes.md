# Design changes after approval

One entry for every change to `docs/system-design.md` or a decision record after the operator's approving review
(PR #141, 2026-12-07T06:44:03Z), written in the same pull request as the change. The reviewer, not the author,
classes each entry `same`, `stronger` or `weaker`; the second reviewer's class is recorded beside it.

Status-line updates that change no statement (PR #142) are not design changes and have no entry.

## 1. B-10's difference kind (commits `38dc961`, `ac8be00`)

- **Sections changed:** 10 ("What parity cannot cover", Races), 14 (fixed defects table, row B-10), 15 (assumptions,
  row #137).
- **What was approved, quoted:** §14: "| B-10 two active bookings for one person (A9) | corrupts data | open, #137
  (answer-soon); stage 7 measures a legacy pin first |"; §10: "The class of the B-10 fix is open (#137): proposed
  `unobservable-fix`, because legacy showed it once but no spec can show it reliably without retries; the reviewer
  decides in stage 9."; §15: "| The B-10 fix is classed `unobservable-fix` (proposed; open) | #137 |".
- **What is now:** B-10 is an `unobservable-fix`; it is established from the legacy code by file and line, and the
  reviewer agrees on its work item before merge (`docs/system-design.md` §10, §14, §15). The citation is
  `signup.php:23-27`, `:30-34`, `:45-48` and `setup/schema.sql:29-37` at `cd6344d` (also B-10 in
  `requirements/requirements.md`). The legacy pin that the approved text planned to measure in stage 7 is dropped: it
  would have recorded legacy's defect and tested nothing in the new application. A9 and A10, the
  statements that hold the fix, are unchanged.
- **Why, and who found it:** the operator answered on #137 (2026-12-07T06:42:45Z): "unobservable-fix is best. use
  that."
- **Reviewer's class:** `same` (schraj-agentic-reviewer, PR #143 review 6216823850: A9, A10 and the commitments
  are unchanged; the only dropped item, the planned legacy pin, tested nothing in the new application).
- **Second reviewer's class:** second reviewer unavailable: Codex usage limit (`docs/second-reviewer-log.md`).

## 2. The reference-data script's environment variables (commit `2eb54df`)

On `main` as `fb53e17` (the squash merge of PR #150); the commits named above are that pull request's own.

- **Sections changed:** 6.3 ("Configuration (environment)"), one row added.
- **What was approved, quoted:** §5: "`npm run reference-data`: inserts the settings rows with the shipped values (or
  values given in the environment) where absent; nothing else (A28)." §6.3 listed no variable for those values.
- **What is now:** §6.3 names `REFERENCE_SITE_NAME`, `REFERENCE_CONTACT_EMAIL`, `REFERENCE_MAIL_FROM` and
  `REFERENCE_TIMEZONE`, read by the configuration module (`server/config/config.server.ts`, `referenceSettings`) and
  used only by `scripts/reference-data.ts` for the rows it creates; a row that exists is never changed (A28 unchanged).
  `.env.example` lists them commented out.
- **Why, and who found it:** the author (W1, sem1-s7n): §5 promised values from the environment and §6.3, the list of
  variables, had none; building §5 as approved needed names for them.
- **Reviewer's class:** `same` (schraj-agentic-reviewer, PR #150 review 6217882053: section 5 as approved already
  promised values given in the environment; the variables are read in the one configuration module and used only for
  rows the script creates, which it never overwrites; A28 and its test are unchanged).
- **Second reviewer's class:** second reviewer unavailable: Codex usage limit (`docs/second-reviewer-log.md`).

## 3. A7: a destination with a space at either end (commit `aa80ef0`)

On `main` as `93c75f4` (the squash merge of PR #156); the commits named above are that pull request's own.

- **Sections changed:** §16 (statement A7); also D-05 in `docs/differences.md`.
- **What was approved, quoted:** A7: "It is followed as given only when it is either a path that begins with a single
  `/` not followed by `/` or `\`, or a relative path that contains no `\`, no scheme and no `:` before its first `/`;
  and in both cases contains no control character. Any other destination goes to the list (B-01 and B-02 fixed)."
- **What is now:** the same, and also neither beginning nor ending with a space; such a destination goes to the list
  (`server/auth/destination.server.ts:45`). Tests: `test/unit/sign-in-rules.test.ts` (A7, "sends any other
  destination to the list"), `test/integration/sign-in.test.ts` (A7, "… a line break or a leading space to the list"),
  and the D-05 `@new-only` spec of F-01.01 ("… or with a space before it …").
- **Why, and who found it:** the reviewer, on PR #154 (review 6218217473): `" //evil.example/x"` passed the approved
  rule, and a browser drops the leading space from a Location, so only React Router's own guard kept the member on
  the site. The fix refuses spaces at either end; it also sends space-padded in-site paths (`" seminars/3"`, `"/x "`)
  to the list, which no legacy page produces (review 6218267105 noted this departure from A7's letter).
- **Reviewer's class:** `stronger` (schraj-agentic-reviewer, PR #156 review 6218385719: it closes the `" //host"`
  gap; every destination the approved A7 sent to the list still goes there; the only other change, space-padded
  paths going to the list, is stated here and in D-05).
- **Second reviewer's class:** second reviewer unavailable: Codex usage limit (`docs/second-reviewer-log.md`).

## 4. The seminar number: legacy's `(int)` reading (commit `9d84bfa`)

On `main` as `1d06abe` (the squash merge of PR #159); the commits named above are that pull request's own.

- **Sections changed:** §6 ("Interfaces", the reading of the seminar number) and §16 (statement A36).
- **What was approved, quoted:** §6: "The seminar number is read from the path on the booking page and from the form
  body only on a booking submission, by its leading digits as legacy reads a number (`8abc` is 8; no digits is 0)";
  A36: "request values are read one way (the cookie-form-address order for `next`, and leading digits for a seminar
  number)".
- **What is now:** the number is read as legacy's `(int)` reads it (`signup.php:5`, PHP 7.4): the leading number,
  with any fraction or exponent, cut toward zero (`8abc` is 8, `1e1` is 10, `0.8e1` is 8; no leading number is 0)
  (`server/booking/booking.server.ts`, `seminarNumber`). Tests: `test/unit/booking-rules.test.ts` ("is read as PHP's
  (int) reads it…") and F-03.01 [S-03.01.02] "a number with a fraction or an exponent is read as a whole number…",
  proven on legacy three times (2026-12-07T09:37:55Z, 09:37:56Z, 09:37:58Z, `sem-1-runlog/legacy-runs.log`) and
  failing on the new application without the fix.
- **Why, and who found it:** the reviewer, on PR #157 (review 6218663765): the approved wording ("leading digits")
  described legacy's reading too narrowly; built to it, `/seminars/1e1` opened seminar 1 where legacy's `1e1` names
  seminar 10. DR-11's decision ("as legacy reads it") is unchanged.
- **Reviewer's class:** `stronger` (schraj-agentic-reviewer, PR #159 review 6218807952: the approved wording described
  legacy's reading too narrowly; A36 still asks for one way, a typed `/seminars/1e1` now opens what legacy opens, and a
  parity spec holds it; nothing a commitment protected is lost).

## 5. DR-13's appendix: where the site icon is served (commit `f6f0357`)

On `main` as `53ad96d` (the squash merge of PR #158); the commits named above are that pull request's own.

- **Sections changed:** DR-13 (Appendix C, finding F14; and its change log). No statement and no part of the decision
  or summary changes.
- **What was approved, quoted:** DR-13, Appendix C: "**Design attack F14 (reviewer): adopted.** One small site icon,
  made for this application, is served at `/assets/` and `/favicon.ico`. The QR-23 test requests it explicitly."
- **What is now:** the one icon is `public/favicon.ico`, served at `/favicon.ico` only, and every page links it there
  (`app/root.tsx`, `links`; `app/failurePage.tsx`). A30 ("one small site icon … served from the application's own
  origin; the browser's default icon address answers with that icon") is unchanged. Tests:
  `test/integration/failures.test.ts` ("[A30] every page names the one site icon, at the browser's default icon
  address"; "[A30] the built application serves the icon at /favicon.ico from its own origin") and the F-04.03
  `@new-only` spec "the site icon answers at the browser's default icon address".
- **Why, and who found it:** the reviewer, on PR #158 (review 6218707612, finding 2): the appendix said `/assets/` as
  well, which W7 did not build; a second copy under `/assets/` would protect nothing A30 does not.
- **Reviewer's class:** `same` (schraj-agentic-reviewer, PR #158 review 6218874561: A30 and DR-13's decision
  already name `/favicon.ico` only; the appendix now agrees with them).
- **Second reviewer's class:** second reviewer unavailable: Codex usage limit (`docs/second-reviewer-log.md`).

## 6. A21: a database that stops answering (commit `8aa9c8d`)

On `main` as `fc32d23` (the squash merge of PR #164); the commits named above are that pull request's own.

- **Sections changed:** §16 (statement A21).
- **What was approved, quoted:** A21: "When PostgreSQL cannot be reached during a page request, the response is only
  the sentence `Database not available. Please try again later.` (with the error text before it when the debug
  setting is on), status 200 as legacy's, and nothing else of the page."
- **What is now:** the same, and a database that stops answering counts as one that cannot be reached. Opening a
  connection has its 5 s limit (`server/db/pool.server.ts`, `connectionTimeoutMillis`), and each query on an open
  connection has `QUERY_LIMIT_MS`, 10 s, longer than DR-06's 5 s lock wait (`server/db/pool.server.ts`). A query past
  its limit counts as unreachable (`server/http/errors.server.ts`, `isDatabaseUnreachable`), and its connection is
  discarded: `pool.query` releases it with the error, and `withTransaction` does the same, skipping the rollback that
  would wait as long again. Tests: `test/integration/failures.test.ts` ("[A21] [QR-05] answers a page with the database
  sentence once a query passes the limit, and keeps no stuck connection"; "[A33] a transaction whose query passes the
  limit fails once, within the limit, and its connection is discarded"), each bite-checked.
- **Why, and who found it:** the reviewer, on PR #162 (review 6218942203): the approved A21 had no case for a
  database that accepts a connection and then stops answering, and every page waited without end.
- **Reviewer's class:** `stronger` (schraj-agentic-reviewer, PR #164 review 6219685299: the clause adds protection
  the approved A21 lacked, weakens nothing, and relates the query limit to DR-06's figure instead of repeating it).
- **Second reviewer's class:** second reviewer unavailable: Codex usage limit (`docs/second-reviewer-log.md`).

## 7. Section 4: the redirect Location and the start-up messages (commit `e6ba8c5`)

On `main` as `a9bbbed` (the squash merge of PR #167); the commits named above are that pull request's own.

- **Sections changed:** §4 (the `config/` and `http/` lines of the layout, and the boundary "Express does what is the
  same for every request").
- **What was approved, quoted:** §4: "`config/` reads and validates the environment once at start (the only reader of
  process.env)"; "`http/` Express middleware: security headers and the per-request nonce, slash redirect, request
  log, cross-site check of every form submission (before React Router's own origin check), session (express-session)
  and the session API handed to React Router, static files, health"; "Express does what is the same for every
  request (DR-04): headers, nonce, slash redirect, request log, cross-site check, session, static files, health and
  test routes."
- **What is now:** §4 also names the middleware that sends a redirect's Location exactly as given
  (`server/http/redirectLocation.server.ts:1-4`, mounted in `server/app.ts`), built for A7 and S-01.01.11 in W3, and
  the start-up messages in `config/` (`server/config/startup.server.ts`, printed by both branches of
  `server/main.ts`): the origin A8 says is logged, and the warning A6 asks for. No statement changes; A6, A7 and A8
  are as approved.
- **Why, and who found it:** the reviewer's economy and fidelity review, finding 6.7 (the middleware is built but §4
  does not list it); the start-up messages are the fix for the audit's departures D4 (A6) and D5 (A8).
- **Reviewer's class:** `same` (schraj-agentic-reviewer, PR #167 review 6220342784: the entry adds to §4 two mechanisms already built for A6, A7 and A8; no statement, commitment or decision record changes, and nothing protected or tested is lost).

## 8. Sign-out without a domain function; proxy ranges; the limiter's clean-up (commits `4c533a7`, `579c45b`, `69e16d7`)

On `main` as `5072554` (the squash merge of PR #168); the commits named above are that pull request's own.

- **Sections changed:** §4 (Boundaries: the list of domain functions), §6.3 (`TRUST_PROXY` row), DR-10 (change log
  only).
- **What was approved, quoted:** §4: "The rules for signing in, booking, cancelling and listing, and all data access,
  live in `server/` as plain functions (`signIn`, `signOut`, `listSeminars`, `seminarForBooking`, `book`, `openCancel`,
  `confirmCancel`) that take values and return results." §6.3: "`TRUST_PROXY` | unset (off) | a hop count or a list of
  proxy addresses when a proxy is in front; `true` is refused at start (A4, A15)". DR-10, Appendix A, alternative (b):
  "Expired rows are removed by the library's own periodic clean-up (`clearExpiredByTimeout`, default on)."
- **What is now:**
  - Sign-out has no domain function: it has no rule beyond ending the session, so the route calls the session API
    directly, as sign-in does once `signIn` has accepted the attempt (`app/routes/sign-out.tsx:7`,
    `app/routes/sign-in.tsx:29`); `server/auth/signOut.server.ts`, a pass-through, is removed. The booking gate's rules
    (A1 and S-01.03.03) are the domain function `bookingRedirect` (`server/auth/access.server.ts:10`), which §4 now
    lists. A5 and A37 are unchanged.
  - `TRUST_PROXY` also refuses a range wider than /8 (IPv4) or /32 (IPv6), the same for IPv4-mapped ranges, and a
    set of ranges that together cover every address (`server/config/config.server.ts`, `trustProxy`), as A4 and A15
    already require ("a setting that would trust any forwarded address is refused at start").
  - The library's clean-up is off; the application deletes ended counts every minute and an empty count after a
    success (`server/auth/addressLimit.server.ts`, `pruneSignInLimits`, `giveAttemptBack`), so A19's "until their
    window ends" holds. DR-10's alternative text is left as written, with a change-log line.
  - Tests: `test/unit/config.test.ts` ("[A15] [A4] refuses proxy ranges that would trust any forwarded address, alone
    or together"), `test/unit/sign-in-rules.test.ts` ("[A1] [A37] who may ask for booking"),
    `test/integration/sign-in-limit.test.ts` ("[A19] what the limit keeps").
- **Why, and who found it:** the reviewer's audit at `fc32d23` (`docs/design-audit-claude.md`, D3, D7, D11) and the
  economy review (`docs/economy-fidelity-claude.md`, 4.1; ledger sem1-7gf).
- **Commits:** `4c533a7` makes the change; `579c45b` merges main, whose entry 7 also changed §4, keeping both changes (the list of domain functions here, the redirect-Location sentence there); `69e16d7` points DR-10's change-log line at this entry's number.
- **Reviewer's class:** `stronger` (schraj-agentic-reviewer, PR #168 review 6220388202: §4 only changes the list of domain functions with A5 and A37 holding; §6.3 refuses strictly more TRUST_PROXY settings; DR-10's library clean-up is replaced by a deletion that removes everything the library's did and more).
- **Second reviewer's class:** second reviewer unavailable: Codex usage limit (`docs/second-reviewer-log.md`).

## 9. No test-only routes: DR-14 replaces DR-12's routes (commits `df6bb06`, `91cfdf3`, `d2ad21f`)

On `main` as `ab32d0c` (the squash merge of PR #169); the commits named above are that pull request's own.

- **Sections changed:** §3 (decisions table: DR-12's row, DR-14 added), §4 (the `testSupport/` line, Express's list,
  the e2e suite's boundary), §6.1 (the `/__test/…` row), §6.3 (the `TEST_ROUTES` row removed), §6.4, §8 (the
  test-only routes row, the internal files row), §9 (`e2e-new`), statements A15, A16 and A18; new record DR-14; DR-12's
  status line and change log.
- **What was approved, quoted:**
  - DR-12's decision: "Specs set up anything else through test-only HTTP routes. Those routes exist only when the
    setting `TEST_ROUTES` is exactly `on`; otherwise they answer \"not found\"."
  - §6.4: "Write-only JSON routes under `/__test/`; each refuses any name, email or title that does not start with
    `sem-1-`; none returns a page, a mail or the content of a record (DR-12). The set is fixed in stage 7 as specs need
    it; each route is listed in `server/testSupport/README.md`. Expected: create an account, create a seminar dated
    relative to the server's today, create a booking without mail, move a seminar's date."
  - A16: "The test-only routes exist only when their setting is exactly `on`. Otherwise their paths answer exactly as
    any unknown path. Only the E2E configurations of A15 switch them on. When on, they refuse any record without the
    run's prefix, and they keep every header and check of A8 and A18. Check: integration, lint."
  - A15 listed "test routes" among the values that weaken a protection; A18 listed "test routes" among the responses
    that carry the headers; §6.3: "| `TEST_ROUTES` | unset (off) | `on` mounts the test-only routes (A16) |".
- **What is now:** no test-only route exists and no setting names one (`server/config/config.server.ts`, the
  `testRoutes` field removed; `server/app.ts` mounts none). DR-14 records the decision; DR-12's decision and summary are
  unchanged and its status line names DR-14. A16 now reads: "The application has no test-only routes (DR-14), and no
  setting switches any on: every address under `/__test/`, read or sent, answers exactly as any unknown address,
  whatever the environment holds. Check: integration." Tests: `test/integration/test-routes.test.ts` ("[A16] [QR-16]
  every /__test/ address, read or sent, answers exactly as an unknown address", run with `TEST_ROUTES=on` and without
  it; it fails when a route is mounted behind the switch), `test/unit/config.test.ts` ("[A16] [QR-16] has no setting
  that switches test-only routes on"). `ci/start-app.sh` still exports `TEST_ROUTES=on`, which nothing reads; its
  removal is a gate change, in its own pull request.
  Commit `91cfdf3` merges `main` into this branch: in §4 it keeps both main's redirect-Location line (entry 7) and
  this entry's removal of the test-only routes; it changes nothing else.
  Commit `d2ad21f` merges `main` again: it renumbers this group's entries after main's entry 8 and changes nothing
  else.
- **Why, and who found it:** the reviewer, in the economy and fidelity review of the part (6.1, high; 1.1): the routes
  were never built, the setting switched nothing on, and `e2e/COVERAGE.md` named a route for two criteria that
  integration tests hold. DR-14's Appendix A gives the evidence that no criterion needed a route.
- **Reviewer's class:** `stronger` (schraj-agentic-reviewer, PR #169 review 6220675589: no route exists and no setting can switch one on, a stricter form of A16's protection, now tested with the switch on and absent; no build-scope criterion loses a test, since each state a route would make is held by integration tests and unreachable on legacy's pages).
- **Second reviewer's class:** second reviewer unavailable: Codex usage limit (`docs/second-reviewer-log.md`).

## 10. Route components held by integration tests of the rendered HTML (commit `df6bb06`)

On `main` as `ab32d0c` (the squash merge of PR #169); the commits named above are that pull request's own.

- **Sections changed:** §9 (`frontend`), §10 (the Integration row).
- **What was approved, quoted:** §9: "`frontend`: the React Router production build, and render tests of the route
  components."
- **What is now:** "`frontend`: the React Router production build. The route components are held by integration tests
  of the rendered HTML (`backend`), not by separate render tests." The integration tests request each page through
  Express and React Router and assert its HTML (for example `test/integration/booking.test.ts`, the booking page
  tests; `test/integration/failures.test.ts`, the not-found and failure pages).
- **Why, and who found it:** the reviewer, in the economy and fidelity review of the part (6.6, low): no render test
  was built, and the HTML tests hold what they would hold.
- **Reviewer's class:** `same` (schraj-agentic-reviewer, PR #169 review 6220675589: no commitment named the render tests; the integration tests render each page through Express and React Router and assert its HTML, which holds what a render test would, and entry 11 holds the browser half).
- **Second reviewer's class:** second reviewer unavailable: Codex usage limit (`docs/second-reviewer-log.md`).

## 11. A31's browser check runs on both applications (commit `df6bb06`)

On `main` as `ab32d0c` (the squash merge of PR #169); the commits named above are that pull request's own.

- **Sections changed:** §10 (the Parity E2E and New-only E2E rows).
- **What was approved, quoted:** §10: "| New-only E2E | Playwright | page titles and headings (QR-12), no failed
  stylesheet or image (QR-23), one header check (QR-20), hydration without console errors or CSP violations, no data
  request from any page (A31) |".
- **What is now:** the A31 check is no longer new-only: at the end of every test, on both applications, no page the
  test opened may have logged a script error, an uncaught exception or a content security policy refusal, and no
  page's script may have asked a server for anything (`e2e/fixtures.ts`, `e2e/drivers/web.ts` `readPageProblems`);
  F-04.03 `[S-04.03.04]` "no page shows a script error or a refused resource, and no page's script asks the server for
  anything…" walks each kind of page. Legacy passes it as it is (three whole-suite runs). The header check stays
  new-only (F-04.03 `[S-04.03.04]` "every page carries a content security policy and forbids framing and content
  sniffing… @new-only", A18, QR-20). Each was shown to fail: a wrong script nonce, a form without whole-page sending,
  and a missing framing header.
- **Why, and who found it:** the reviewer, in the economy and fidelity review of the part (6.5): neither check had been
  built. Running the A31 check on both applications needs no exception entry and compares like with like.
- **Reviewer's class:** `stronger` (schraj-agentic-reviewer, PR #169 review 6220675589: the approved single new-only check becomes the same check at the end of every test on both applications, plus a walk of every kind of page; the new-only header check is kept as approved).
- **Second reviewer's class:** second reviewer unavailable: Codex usage limit (`docs/second-reviewer-log.md`).

## 12. Section 6.1: the plain-text answers given before the pages (commit `eef460b`)

On `main` as `ab32d0c` (the squash merge of PR #169); the commits named above are that pull request's own.

- **Sections changed:** §6.1 (two rows added to the table of addresses).
- **What was approved, quoted:** §6.1: "| `/assets/…`, `/favicon.ico` | no | React Router's scripts, the stylesheet and the
  site icon, cacheable | none | QR-23, A30 |" and "| anything else, legacy's `.php` addresses included | no | `404`
  with a not-found page in the site's layout | | S-04.03.10 |".
- **What is now:** §6.1 also lists, as built in W7: a `/assets/…` address naming no file answers `404` with the plain
  text "Not found", before the session and the pages (`server/http/errors.server.ts` `assetNotFound`, mounted in
  `server/app.ts`); an address rejected before the pages with a client-error status (a malformed percent-encoding)
  answers that status with the plain text "Not found" or "Bad request", not A22's failure page, with the security
  headers (`server/http/errors.server.ts` `errorHandler`). Tests: `test/integration/failures.test.ts` ("[A22] a malformed
  address keeps its client-error status (400), not 500") and
  `test/integration/headers.test.ts` ("[A18] carries them on a static file and on a missing asset, which never reaches
  the pages"). No statement changes.
- **Why, and who found it:** the reviewer's economy and fidelity review, findings 1.2 and 1.3 (low): both answers are
  built and justified but §6.1 did not mention them; asked for again on PR #169 (review 6220675589).
- **Reviewer's class:** `same` (schraj-agentic-reviewer, PR #169 review 6221186682: it documents behaviour already built, `assetNotFound` and `errorHandler`, and changes no statement).
- **Second reviewer's class:** second reviewer unavailable: Codex usage limit (`docs/second-reviewer-log.md`).

## 13. The reload and the envelope sender are approved-change differences (commits `29553b2`, `5181c77`, merge `ac3f5ce`)

- **Sections changed:** §10 ("What parity cannot cover": "Reloading a form's result" and "Raw mail headers and
  envelope"), §14 (the paragraph on the operator-directed differences, and the sentence on the regressions not fixed);
  the change logs of DR-02 and DR-07 (their decisions and summaries are unchanged). In commit `5181c77`, §10
  ("Reloading a form's result") also says which reload specs are exceptions. The merge `ac3f5ce` of `main` (with
  entry 14) keeps both entries' lines in DR-07's change log, this entry's first. No statement (A…) changes.
- **What was approved, quoted:** §10: "it is an operator-directed difference (section 14), and those specs' new-side
  results are listed as exceptions." and "the envelope sender difference is a regression listed with the
  recommendation to keep it (#139)."; §14: "Directed by the operator in the design review (PR #141), each listed in
  `docs/differences.md` as a regression with the operator's direction quoted and taken to the owner decisions, because
  no allowed kind covers them:" and "Not fixes, listed as regressions with a recommendation: the administrator's SQL
  (…; #138), the mail envelope sender (#139)."
- **What is now:** the reload of a form's result (D-17) and the mail's envelope sender (D-19) are `approved-change`
  differences (`docs/system-design.md` §10, §14; `docs/differences.md`, section approved-change). The behaviour built
  is unchanged. Each legacy pin now runs in the suite as ` @legacy-only` beside a ` @new-only` test of the new
  behaviour, with an `approved-change` exception entry for each (`e2e/parity-exceptions.yaml`):
  `e2e/specs/F-03.01-booking.spec.ts` `[S-03.01.08]` "reloading the confirmation sends the booking again: the
  duplicate message, and nothing more is booked (D-17 pinned) @legacy-only" and "reloading the confirmation shows the
  seminar list, and nothing more is booked @new-only" (A25, A31); `e2e/specs/F-03.02-confirmation-mail.spec.ts`
  `[S-03.02.05]` "the envelope sender is the web server's own account, not the configured sender (D-19 pinned)
  @legacy-only" and "the envelope sender is the address in the configured sender @new-only" (A29). `e2e/pending/` is
  empty. §10 now says that only the booking reload's specs are exceptions: the cancel and sign-in reload specs
  assert what both applications show and pass on both, so they need no entry (the approved text said "those specs'
  new-side results are listed as exceptions", which was not true of them; the reviewer on PR #200, review
  6227036113). The new addresses (D-16) and the administrator's SQL (D-18) stay regressions here.
- **Why, and who found it:** the owner on #197
  (https://github.com/schraj/sem-1-app/issues/197#issuecomment-7489817736), answering #160: "count both as
  `approved-change`. I do not want legacy's reload back."
- **Reviewer's class:** `same` (schraj-agentic-reviewer, PR #200 review 6227036113: the built behaviour, every statement and commitment, and both decision records' decisions and summaries are unchanged; only the kind of the D-17 and D-19 differences changes, decided by the owner on #197, and the new-side behaviour is now also held by E2E tests).
- **Second reviewer's class:** second reviewer unavailable: Codex usage limit (`docs/second-reviewer-log.md`).

## 14. A23: the booking page says when the confirmation could not be sent (commit `86d045c`)

- **Sections changed:** §16 A23 (a commitment; the mark kept), §6.2 (one sentence added), §14 (the list of kept
  legacy behaviour: B-11's wording no longer kept); DR-07's change log (its decision and summary unchanged).
- **What was approved, quoted:** A23: "The confirmation is sent once, after the booking is committed. If sending fails
  or times out (timeouts: DR-07), the booking stands, the failure is logged, the member sees the same confirmation
  page, and nothing is retried." §14: "Kept although it looks wrong (the defects rule; #140): … B-11, …".
- **What is now:** A23: the confirmation is still sent once, after the commit, within DR-07's time limits, and the
  result page is sent only once the relay has taken the mail or sending has failed. If sending fails, is refused or
  times out, the booking stands, the failure is logged, nothing is retried, and the page says "Thank you, your place
  is booked. The confirmation could not be sent to <email>." instead of legacy's claim that it was sent; when the
  relay takes the mail the page is legacy's. The sender reports whether the relay took the mail
  (`server/mail/confirmation.server.ts` `sendConfirmation`), the booking passes it on
  (`server/booking/booking.server.ts`, `mailSent`), and the page words the result from it (`app/bookingPage.tsx`).
  Tests: `test/integration/booking-mail-failure.test.ts` (relay's port closed, a silent relay, a relay refusing the
  recipient, and a relay taking the mail with legacy's wording) and `test/integration/booking.test.ts` ("[A23] [QR-06]
  keeps the booking and says the confirmation could not be sent when the relay refuses the mail; one log line, nothing
  retried"). §14 keeps the rest of B-11: a member whose mail was lost has no other way to cancel. Listed as D-21
  (`approved-change`) in `docs/differences.md`; QR-06 reworded to match.
- **Why, and who found it:** the owner on #197
  (https://github.com/schraj/sem-1-app/issues/197#issuecomment-7489817736), item 3 (#184, #190, B-11): "change the
  wording of the page when sending fails, so it does not say a confirmation was sent. No other way to cancel in this
  build."
- **Reviewer's class:** `weaker` (schraj-agentic-reviewer, PR #199 review 6226887847: the approved commitment A23 promised the member "sees the same confirmation page" when sending fails, and that is no longer kept; decided by the owner on #197, item 3, so it stands and is listed as D-21). It is the owner's own decision, so no `design-change` question is opened.

## 15. Redirects from legacy's three page addresses: DR-15 replaces DR-11 in part (commits `2da96d9`, `42f2c07`, `0e9d92a`, `9a1018c`)

- **Sections changed:** §1, §3 (the decisions table: DR-15 added), §6.1 (the opening paragraph; three rows added; the
  "anything else" row), §14 (the new addresses, now under their own paragraph: directed by the operator and approved
  by the owner on #197, an `approved-change`, no longer among the regressions), §17 (A38, DR-15), statements A17 and A38 (new); new record DR-15;
  DR-11's status line and change log.
- **What was approved, quoted:**
  - DR-11's decision: "Legacy's addresses are not answered."
  - §6.1: "| anything else, legacy's `.php` addresses included | no | `404` with a not-found page in the site's layout
    | | S-04.03.10 |".
  - §14: "Directed by the operator in the design review (PR #141), each listed in `docs/differences.md` as a regression
    with the operator's direction quoted and taken to the owner decisions, because no allowed kind covers them: - the
    new addresses: legacy's `.php` addresses answer \"not found\"".
  - A17: "A redirect within the application (after sign-in, after sign-out, for repeated slashes, to the list) names a
    path only."
- **What is now:** a GET or HEAD of `/index.php`, `/login.php` or `/signup.php` answers 301 to `/`, to `/sign-in` with
  the query carried, or to `/seminars/<the last id as one encoded path segment>` (`/seminars` without one), before the
  session (`server/http/legacyAddresses.server.ts`, mounted in `server/app.ts`). `/cancel.php`, `/logout.php`, other
  legacy files and other spellings of the three paths answer 404 as before; a form sent to an old address gets the 405
  failure page as before. New statement A38 [commitment]; A17 adds "from a legacy page address" to the redirects that
  name a path only. DR-15 records the decision; DR-11's decision and summary are unchanged and its status line names
  DR-15. Tests: `test/integration/legacy-addresses.test.ts` (12 tests, "[A38] …", failing before the change), and one
  parity test per feature ("an old bookmark of …" in F-01.01 `[S-01.01.10]`, F-02.01 `[S-02.01.01]`, F-03.01
  `[S-03.01.03]`), proven on legacy three times (2026-12-07T17:49:57Z, 17:49:59Z, 17:50:01Z,
  `sem-1-runlog/legacy-runs.log`) and passing on the new application.
  Commit `0e9d92a` merges `main` (PR #199) into this branch: in `docs/system-design.md` it keeps both main's A23, §6.2
  and §14 wording (entry 14) and this entry's changes; it changes nothing else.
  Commit `9a1018c` merges `main` (PR #200) into this branch: it keeps main's §10 and its change-log line (entry 13)
  and this entry's changes; in §14, where entry 13 moved the reload difference out of the regressions, the reload
  bullet now stands under its own sentence ("Directed by the operator in the design review (PR #141) and approved by
  the owner on #197 …, listed in `docs/differences.md` as an `approved-change` (D-17) with the operator's direction
  quoted"), since no regression is left in that paragraph; it changes nothing else.
- **Why, and who found it:** the owner on #197 (item 4, #196;
  https://github.com/schraj/sem-1-app/issues/197#issuecomment-7489817736): "yes, permanent redirects from the three
  page addresses (list, sign-in, booking page). Old cancel links: leave as they are."
- **Reviewer's class:** `stronger` (schraj-agentic-reviewer, PR #201 review 6226981836: decided by the owner on #197; it adds commitment A38, held by integration and parity tests, and extends A17 to the redirects, while everything an earlier commitment protected or tested stays protected and tested).
- **Second reviewer's class:** second reviewer unavailable: Codex usage limit (`docs/second-reviewer-log.md`).

## 17. A10 and section 14: a seminar refuses bookings at its capacity (commits `291abc8`, `8be9733`; merges `0ff7538`, `9a7f4d1`, `428e59b`, both sides kept)

- **Sections changed:** §16 A10 [commitment] (the capacity rule and the waiting-list branch); §14 (B-09 moves from
  "Kept although it looks wrong" to a new list "Decided by the owner on #197"); the change log of
  `docs/system-design.md`; DR-06's status line (a pointer to its change log and D-23) and change log (its summary and
  decision are not edited).
- **What was approved, quoted:** A10: "The number of active bookings must not already exceed the capacity, so
  capacity + 1 places can be taken (B-09 kept). When the seminar is over capacity and `waitlist_enabled` is "1",
  nothing is stored, no mail is sent, and the error page of A22 is shown."; §14: "Kept although it looks wrong (the
  defects rule; #140): B-06 for sign-out, B-07, B-09, B-11, …"; DR-06's summary: "full (refuse only when active
  bookings already exceed capacity, B-09 kept)".
- **What is now:** A10 (still a commitment): the number of active bookings must be below the capacity; once it has
  reached the capacity the booking is refused with legacy's full message, so at most the capacity is taken, also by
  simultaneous bookings; the seminar is full by the same condition under which the list shows "Full"; full with
  `waitlist_enabled` = "1" gives the error page, nothing stored, no mail. Built in `server/booking/booking.server.ts`
  (`isFull`, used by `book` under the seminar's lock and by `server/seminars/list.server.ts` for "Full"). Tests:
  `test/unit/booking-rules.test.ts` ("[A10] is not full at capacity - 1 active bookings, and full at the capacity and
  past it"); `test/integration/booking.test.ts` ("[A10] accepts a booking while the active bookings are below the
  capacity, up to capacity - 1 before it", "[A10] refuses once the active bookings have reached the capacity, with the
  full message, the form again and no mail", "[A10] [QR-10] [S-03.01.12] twelve members booking a seminar of capacity
  4 at the same moment take exactly 4 places and get 4 mails", "[A10] [A22] [S-03.01.10] with the waiting list switched
  on, a booking on a seminar at capacity stores nothing, sends no mail and shows the error page with status 500");
  `e2e/specs/F-03.01-booking.spec.ts` ("a seminar the list shows as Full refuses a booking with the full message, shows
  the form again and sends no mail @new-only", with legacy's capacity + 1 kept as `@legacy-only` pins). Difference
  D-23 (`approved-change`).
- **Why, and who found it:** the owner on #197, item 7 (https://github.com/schraj/sem-1-app/issues/197#issuecomment-7489817736):
  "fix it. A seminar refuses bookings once its capacity is reached." (B-09, #27).
- **Reviewer's class:** `stronger` (schraj-agentic-reviewer, PR #203 review 6227138410: A10 still holds the lock, legacy's order, the duplicate-before-full rule, the full message with the form, the waiting-list error page and the lock wait, all still tested; its bound under simultaneous bookings tightens from capacity + 1 to the capacity; the refusal at "Full" was decided by the owner on #197 item 7, D-23).
- **Second reviewer's class:** second reviewer unavailable: Codex usage limit (`docs/second-reviewer-log.md`).
