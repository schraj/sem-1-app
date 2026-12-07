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

## 4. DR-13's appendix: where the site icon is served (commit `f6f0357`)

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
- **Reviewer's class:** pending.
- **Second reviewer's class:** second reviewer unavailable: Codex usage limit (`docs/second-reviewer-log.md`).
