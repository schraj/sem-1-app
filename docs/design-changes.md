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
