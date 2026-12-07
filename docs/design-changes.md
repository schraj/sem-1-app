# Design changes after approval

One entry for every change to `docs/system-design.md` or a decision record after the operator's approving review
(PR #141, 2026-12-07T06:44:03Z), written in the same pull request as the change. The reviewer, not the author,
classes each entry `same`, `stronger` or `weaker`; the second reviewer's class is recorded beside it.

Status-line updates that change no statement (PR #142) are not design changes and have no entry.

## 1. B-10's difference kind (commit `38dc961`)

- **Sections changed:** 10 ("What parity cannot cover", Races), 14 (fixed defects table, row B-10), 15 (assumptions,
  row #137).
- **What was approved, quoted:** §14: "| B-10 two active bookings for one person (A9) | corrupts data | open, #137
  (answer-soon); stage 7 measures a legacy pin first |"; §10: "The class of the B-10 fix is open (#137): proposed
  `unobservable-fix`, because legacy showed it once but no spec can show it reliably without retries; the reviewer
  decides in stage 9."
- **What is now:** B-10 is an `unobservable-fix`; it is established from the legacy code by file and line, and the
  reviewer agrees on its work item before merge (`docs/system-design.md` §10, §14, §15). A9 and A10, the
  statements that hold the fix, are unchanged.
- **Why, and who found it:** the operator answered on #137 (2026-12-07T06:42:45Z): "unobservable-fix is best. use
  that."
- **Reviewer's class:** _pending_
- **Second reviewer's class:** second reviewer unavailable: Codex usage limit (`docs/second-reviewer-log.md`).
