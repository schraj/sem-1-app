# CI cost

Part 1 is true at commit `fc32d232b2fa6c5aca0542e615b5f76f1af38118` (`main`, after the last work item, #164); part 2 and the totals at the merge of PR #176 (stage 10), computed 2026-12-07 after it.

## Part 1 (stages 6 to 8: pipeline, scaffold, parity specs and every work item)

Computed from the GitHub Actions job records of `schraj/sem-1-app`: 61 workflow runs from 2026-12-07T00:00Z to 2026-12-07T10:46Z, each job's duration rounded up to the minute, Linux minutes counted once (every job runs on `ubuntu-latest`). Script: `job-minutes.py` in the knowledge base's run records.

| job | jobs run | minutes |
|---|---|---|
| parity-legacy | 58 | 193 |
| e2e-smoke | 37 | 68 |
| backend | 59 | 62 |
| frontend | 59 | 59 |
| lint | 59 | 59 |
| e2e-plan | 59 | 59 |
| parity | 58 | 58 |
| e2e-full | 22 | 51 |
| design-changes | 37 | 37 |
| evidence-gate | 37 | 37 |
| e2e | 37 | 37 |
| main-red | 22 | 22 |
| scheduled-red | 7 | 7 |
| test (first commit's placeholder workflow) | 2 | 2 |
| **total** | 553 | **751** |

| event | minutes |
|---|---|
| pull_request | 487 |
| push (to `main`) | 223 |
| schedule | 41 |

The legacy job is the largest single cost (193 of 751 minutes, 26%), because the brief runs the whole legacy suite on every pull request. The small jobs (`e2e-plan`, `e2e`, `parity`, `main-red`, `design-changes`, `evidence-gate`) each take seconds but are billed a full minute: together 270 minutes, 36% of the total.

## Red main and waiting (`ci/red-main-report.mjs`)

22 whole-suite runs of `main` read, 2026-12-07T07:20:45Z to 2026-12-07T10:48:13Z; **`main` went red 0 times**, so no culprit search ran and no search covered any commits.

| runs | count | queued, median | queued, p90 | working, median | working, p90 |
|---|---|---|---|---|---|
| pull requests | 36 | 0.0 min | 0.3 min | 4.7 min | 5.5 min |
| main | 22 | 0.0 min | 0.0 min | 4.7 min | 5.7 min |

## My minutes waiting on CI, per work item (from `docs/item-times.tsv`)

| item | ci_wait_min |
|---|---|
| W1 sem1-s7n data foundation (#150) | 4 |
| W1b sem1-ik5 E2E start loads sample data (#151, gate) | ~5 |
| W2 sem1-6db seminar list (#152) | ~5 |
| sem1-9ei merge check exceptions travel (#153) | ~2 |
| W3 sem1-cpb sign in (#154) | ~8 |
| W4 sem1-08s sign out (#155) | ~6 |
| W5 sem1-2vq booking and mail (#157) | ~6 |
| sem1-dmj seminar number as PHP (int) (#159) | ~12 |
| sem1-6xy gate: design-change check and merges (#163) | ~14 |
| W6 sem1-88h cancelling from the link (#161) | ~20 |
| W7b sem1-03q health (#162) | ~20 |
| W7 sem1-qtj every page and failure (#158) | ~25 |
| sem1-6ha A21 query limit (#164) | ~15 |

## Incidents

- 2026-12-07T09:41Z, PR #159: I pushed commit `34ffc34` while the `parity-legacy` job of `e110830` was still running, against rule 5 of "CI cost"; the pull-request concurrency group cancelled that run, and its legacy minutes were paid for nothing.

## Part 2 (stage 9, the part review and its fixes, and stage 10, the parity-full run)

36 workflow runs from 2026-12-07T10:46:49Z to the end of stage 10 (PRs #165 to #176 and their pushes to `main`), computed the same way (`job-minutes.py`, durations rounded up, Linux minutes counted once).

| job | jobs run | minutes (each rounded up) |
|---|---|---|
| parity-legacy | 36 | 157 |
| e2e-full | 18 | 86 |
| backend | 36 | 72 |
| e2e-smoke | 19 | 42 |
| lint | 36 | 36 |
| frontend | 36 | 36 |
| e2e-plan | 36 | 36 |
| parity | 36 | 36 |
| design-changes | 21 | 21 |
| e2e | 21 | 21 |
| evidence-gate | 21 | 21 |
| main-red | 16 | 16 |
| scheduled-red | 4 | 4 |
| **total** | 336 | **584** |

| event | minutes |
|---|---|
| pull_request | 334 |
| push | 199 |
| schedule | 51 |

## Totals at the end of stage 10

97 workflow runs, **1 335 minutes** (part 1: 751; part 2: 584). The legacy job: 350 minutes (26%).

## Red main and waiting, at the end of stage 10 (`ci/red-main-report.mjs`)

36 whole-suite runs of `main` read, 2026-12-07T07:20:45Z to 2026-12-07T13:41:04Z; **`main` went red 0 times**, so no culprit search ran and no search covered any commits.

| runs | count | queued, median | queued, p90 | working, median | working, p90 |
|---|---|---|---|---|---|
| pull requests | 57 | 0.0 min | 0.1 min | 5.1 min | 6.2 min |
| main | 36 | 0.0 min | 0.0 min | 5.3 min | 6.4 min |

## My minutes waiting on CI, stage 9 items (from `docs/item-times.tsv`)

| item | ci_wait_min |
|---|---|
| sem1-uzt G4 A6 warning, A8 README and log, dead code (#167) | ~13 |
| sem1-d01 G1 sign-in and access departures (#168) | ~12 |
| sem1-2nv G2 failures (#170) | ~13 |
| sem1-69j G3 test routes, A18 and A31 checks (#169) | ~21 |
| sem1-ayv bite checks, statements and QRs (#171) | ~14 |
| sem1-j0c gate: TEST_ROUTES residue (#172) | ~6 |
| sem1-5bn G5 low economy findings (#173) | ~15 |
| sem1-xpq bite checks, E2E specs, exceptions, readers (#174) | ~8 |

The parity-full run of stage 10 (run 47833326729, PR #176) took 7 minutes 19 seconds from the first job's start to the comparison's end; its legacy job 5 minutes.
