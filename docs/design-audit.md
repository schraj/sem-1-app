# Design audit (stage 9.2), both reviewers' marks

- **Commit audited:** `fc32d232b2fa6c5aca0542e615b5f76f1af38118` (`main`).
- **The reviewer:** `design-audit-claude.md`, in the knowledge base's `process-archive/app-main-9715217/docs/` (schraj-agentic-reviewer, on the session's model, wrote none of the code).
- **Astra:** second reviewer unavailable: usage limit (see `docs/second-reviewer-log.md`, 2026-12-07, stage 9). No Astra mark exists; this audit had one reviewer.
- **Prompt parts that need the legacy source:** none. The audit compares the design with the new code only; the prompt Astra would have had is the reviewer's prompt unchanged.
- **Rule:** a departure found by either reviewer is a departure; where the marks differ the weaker stands. With one reviewer, the mark is the reviewer's.
- **Fixes:** each departure was fixed through an ordinary pull request; the reviewer then re-checked only what the fixes touched (9.7) and gave the new mark named in the fix column. After the re-check every statement holds except A25, `cannot tell` from the code alone.
- **Re-check, A16, A18, A31 (touched by PR #169):** holds (review 6221186682).

| Statement | Reviewer | Astra | Mark that stands | Fix |
|---|---|---|---|---|
| A1 | departs | unavailable | departs | PR #168 (re-check: holds, review 6220696681) |
| A2 | departs | unavailable | departs | PR #168 (re-check: holds, review 6220388202) |
| A3 | holds | unavailable | holds | — |
| A4 | departs | unavailable | departs | PR #168 (re-check: holds, review 6220388202) |
| A5 | holds | unavailable | holds | — |
| A6 | departs | unavailable | departs | PR #167 (re-check: holds, review 6220342784) |
| A7 | holds | unavailable | holds | — |
| A8 | departs | unavailable | departs | PR #167 (re-check: holds, review 6220342784) |
| A9 | holds | unavailable | holds | — |
| A10 | holds | unavailable | holds | — |
| A11 | holds | unavailable | holds | — |
| A12 | holds | unavailable | holds | — |
| A13 | departs (low) | unavailable | departs (low) | PR #170 (re-check: holds, review 6220669302) |
| A14 | holds | unavailable | holds | — |
| A15 | departs | unavailable | departs | PR #168 (proxy ranges; re-check: holds, review 6220388202); PR #169 (wording after DR-14; holds, review 6221186682) |
| A16 | holds (vacuously) | unavailable | holds (vacuously) | — |
| A17 | holds | unavailable | holds | — |
| A18 | holds | unavailable | holds | — |
| A19 | departs (low) | unavailable | departs (low) | PR #168 (re-check: holds, review 6220696681) |
| A20 | holds | unavailable | holds | — |
| A21 | departs | unavailable | departs | PR #170 (re-check: holds, review 6220669302) |
| A22 | holds | unavailable | holds | — |
| A23 | holds | unavailable | holds | — |
| A24 | holds | unavailable | holds | — |
| A25 | cannot tell | unavailable | cannot tell | none needed: the reviewer cannot judge wording against legacy without legacy; it rests on the parity suite (`docs/parity-final.md`) |
| A26 | holds | unavailable | holds | — |
| A27 | holds | unavailable | holds | — |
| A28 | holds | unavailable | holds | — |
| A29 | holds | unavailable | holds | — |
| A30 | holds | unavailable | holds | — |
| A31 | holds | unavailable | holds | — |
| A32 | holds | unavailable | holds | — |
| A33 | holds | unavailable | holds | — |
| A34 | holds | unavailable | holds | — |
| A35 | holds | unavailable | holds | — |
| A36 | departs (low) | unavailable | departs (low) | PR #168 (one trim; holds, review 6220388202) and PR #170 (failure page drawn one way; holds, review 6220669302) |
| A37 | departs (low) | unavailable | departs (low) | PR #168 (re-check: holds, review 6220388202) |
