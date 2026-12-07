# CI cost

Part 1 is true at commit `fc32d232b2fa6c5aca0542e615b5f76f1af38118` (`main`, after the last work item, #164); part 2 and the totals at the merge of PR #176 (stage 10), computed 2026-12-07 after it. Part 3 (stages 11 to 14) and the run totals are true at `38f4b49` (`main`, the last code change), computed 2026-12-07T22:36Z.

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

## Part 3 (stages 11 to 14: closing reviews, fix round, owner decisions, the answers round and handover)

81 workflow runs created from 2026-12-07T13:50:00Z to 2026-12-07T22:36Z (PRs #177 to #211, their pushes to `main`, and
the hourly schedule), computed the same way (`job-minutes.py`, durations rounded up, Linux minutes counted once). Jobs
still running when the figures were read (the push runs of #211 and #210) are counted only if they had finished. The
`evidence-gate` job runs until #208 removed it.

| job | jobs run | minutes (each rounded up) |
|---|---|---|
| parity-legacy | 78 | 391 |
| e2e-full | 37 | 212 |
| backend | 78 | 154 |
| e2e-smoke | 41 | 133 |
| parity | 78 | 81 |
| e2e-plan | 80 | 80 |
| lint | 80 | 80 |
| frontend | 80 | 80 |
| design-changes | 50 | 50 |
| e2e | 50 | 50 |
| evidence-gate | 43 | 43 |
| main-red | 25 | 25 |
| scheduled-red | 12 | 12 |
| **total** | 732 | **1391** |

| event | minutes |
|---|---|
| pull_request | 861 |
| push | 364 |
| schedule | 166 |

The schedule cost more here than before (166 minutes): `main` moved on most hours of the answers round, so most hourly
runs ran the whole legacy suite. The legacy job is again the largest cost (391 of 1 391 minutes, 28%).

## Totals at the last code change

178 workflow runs, **2 726 minutes** (part 1: 751; part 2: 584; part 3: 1 391). The legacy job: 741 minutes (27%).

## Red main and waiting, at the last code change (`ci/red-main-report.mjs`)

64 whole-suite runs of `main` read, 2026-12-07T07:20:45Z to 2026-12-07T22:21:38Z; **`main` went red 0 times**, so no
culprit search ran and no search covered any commits. Three runs on `main` failed without a test result and are not red
under the brief: run 47888045718 at `1b7621c` (#199's merge), where the step `infra: browsers` timed out, and run
47899806269 at `aa75bb4` (#204's merge), a GitHub start-up failure with no job started; the next whole-suite runs at the
same commits passed. A third, run 47925957267 at `2ec4315` (#208's merge), failed on the legacy job's step
`infra: browsers`; no later run at that commit exists, and the next run on `main` (at `950937a`, #209's merge)
passed. It is infrastructure, not red, and was missed when this section was first written.

| runs | count | queued, median | queued, p90 | working, median | working, p90 |
|---|---|---|---|---|---|
| pull requests | 107 | 0.0 min | 0.1 min | 5.9 min | 8.9 min |
| main | 65 | 0.0 min | 0.0 min | 6.1 min | 10.4 min |

## My minutes waiting on CI, stages 12 to 14 (from `docs/item-times.tsv`)

| item | ci_wait_min |
|---|---|
| sem1-efz HSTS when the site address is https (#194) | 6 |
| sem1-qyb request bodies have a bound (#193) | ~22 |
| sem1-e3w answers 3: wording when the mail fails (#199) | 14 |
| sem1-dun answers 2: D-17 and D-19 (#200) | 21 |
| sem1-e12 answers 4: redirects (#201) | 32 |
| sem1-2ld answers 7: refusal at capacity (#203) | 28 |
| sem1-6x6 answers 5, 6, 8: sign-in (#204) | 30 |
| sem1-96w answers 9: gate hardening (#202) | 32 |
| sem1-jkn the empty pending allow-list (#205) | 16 |
| sem1-sd8 H2 user guide draft (#207) | 9 |
| sem1-7cf H1 conventions, AGENTS.md (#206) | 31 |
| sem1-fb2 H5 newcomer test fixes (#209) | 12 |
| sem1-eee H6 process residue (#208, #210) | 31 |
| sem1-4vl merge-check fix (#211) | ~10 |

The `parity-full` run on the last code change (run 47930488985, PR #210) took 9 minutes 4 seconds from its first
job's start to the comparison's end; its legacy job 4 minutes.

Incident, part 3: on PR #212 (documents only) I pushed `b90dbf5` while the legacy job of `7d7b419`'s run
(47935961034) was running, against rule 5 of "CI cost". The run was cancelled and its legacy job (22:38:41Z to
22:41:56Z) was paid for nothing. The next push (`898c271`) cancelled the run of `b90dbf5` before its legacy job had
started.
