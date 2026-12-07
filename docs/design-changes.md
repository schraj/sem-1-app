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
