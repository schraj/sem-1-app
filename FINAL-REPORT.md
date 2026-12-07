# Final report: sem-1, the seminar booking application rewritten

**One reviewer:** the second reviewer (GPT-6.2 Astra through the Codex CLI) was unavailable for the whole run because
of a usage limit (`docs/second-reviewer-log.md`), so every review in this report had one reviewer.

- **True at:** `main` at `25c8e0b`, with this file added.
- **The last code commit:** `38f4b49` (PR #210). It passed `parity-full` on its head in run 47930488985.

## 1. What is done

The whole of the legacy application is rebuilt: TypeScript at both ends, React Router 8 in framework mode hosted in
Express 5, and PostgreSQL. It covers:
- signing in and signing out;
- the list of seminars;
- the booking form for one seminar and the confirmation mail it sends;
- cancelling a booking from the link in that mail;
- the foundation those need: sessions, settings, the mail outbox, the security headers, health, the sample data and
  the start-up checks.

The README takes a newcomer from a fresh clone to a running application, its tests and a signed-in member of staff.
That was tested twice:
- stage 11: a fresh-clone run from the README;
- stage 14.6: the newcomer test (section 10).

**Every document named under "Done when" is on `main`:** `docs/domain-briefing.md`, `docs/user-guide-draft.md`,
`docs/requirements.html`, `docs/quality-requirements.md`, `docs/system-design.md`, `docs/decisions/`,
`docs/design-review-log.md`, `docs/design-attack.md`, `docs/design-changes.md`, `docs/trace.md`,
`docs/design-audit.md`, `docs/differences.md`, `docs/parity-final.md`, `docs/ci-cost.md`, `docs/owner-decisions.md`,
`docs/conventions.md`, `AGENTS.md` and `CLAUDE.md`. This file joins them when its pull request merges.

**Commits named.** Each generated or dated document names the commit it is true at, with these exceptions:
- `docs/trace.md` names `2441cdf`, a commit on #212's branch. Its content is identical when regenerated at
  `38f4b49`; the reviewer checked this on #212.
- `docs/decisions/` and `docs/design-review-log.md` are records: they give dates and pull requests, not a commit.
- `docs/differences.md` says it is true at the commit that last changed it.
- `docs/domain-briefing.md` and `docs/quality-requirements.md` name the legacy commit they describe.

**Parity.** `docs/parity-final.md` is computed from run 47930488985 on the last code change:

| Result | Tests |
|---|---|
| Parity (passed on both applications) | 139 |
| `@legacy-only` pins, approved exceptions | 14 |
| `@new-only`, approved exceptions | 13 |
| Pending, divergence or broken | 0 |
| **Total** | **166** |

- The exceptions file has 27 entries. All 27 were used and approved by the reviewer, and none is stale.
- **10 of the 74 stories are preserved** by the brief's definition: every acceptance criterion has a test that ran on
  both applications and passed, or an approved exception.
- **No story fails a test.** The other 64 fall in two groups. `docs/parity-final.md` gives the reason for each story.
  - **42 not preserved.** Each has at least one criterion held only by unit, integration or new-only tests, or
    differing by an approved difference that no page can show. One of them, S-04.03.06, is there because a criterion
    (AC4, "the pages use no images") has no test. The reviewer found this on #212; it is backlog in #213.
  - **22 untested end to end:** administration by database, and the scheduled and outside behaviour.
- **S-03.01.09** (refusal when the seminar is full) counts as preserved only through approved D-23 exceptions. Read
  more strictly, the count is 9.

**Trace.** `docs/trace.md` has 62 rows: the numbered statements A1 to A38 and the quality requirements. Each row has
tests and was shown to bite on a scratch branch.

**Quality requirements.** There are 24, QR-01 to QR-24, and each has its test. None is reported as not met.

## 2. What is not built

**Nothing is left out by intention.** Every page and behaviour of the legacy application is built.

**Differences from legacy.** Each is listed once in `docs/differences.md`:

| Kind | Differences |
|---|---|
| `approved-change` | D-01 to D-04, D-16, D-17, D-19, D-21, D-22, D-23 |
| `legacy-bug` | D-05 to D-08 |
| `unobservable-fix` | D-09 to D-15 |
| Regression, with the recommendation to keep it | D-18, D-20 |

- **D-18:** the administrator's SQL changes with the new data model.
- **D-20:** an escaped error text under debug.

**Kept legacy behaviour.** It stays as legacy has it under the defects rule. It is listed for the owner in
`docs/owner-decisions.md` and in #192.

**What stays open is backlog.** These issues remain open in `schraj/sem-1-app`:
- **Stories:** the 64 that are not counted as preserved.
- **Kept or partly fixed legacy bugs:** #24 (B-06, sign-out), #25 (B-07), #29 (B-11), #30 (B-12), #31 (B-13),
  #33 (B-15), #35 (B-17), #36 (B-18) and #125 (B-22).
- **Business questions:** the 13 open `req:question` items.
- **The closing-review findings:** #180 and #188 (waiting for the reviewers' re-check) and #192 (inherited).
- **#213:** S-04.03.06 AC4 has no test.
- **The requirement tree above the stories:** the 4 epics (#43, #61, #68, #94), the 10 features, and the discrepancy
  items #40 to #42.

These tasks stay open in the ledger:
- sem1-01a and sem1-9px: possible flaky tests, each seen once locally.
- sem1-rrz: an operations note about idle transactions on the PostgreSQL server.
- sem1-0sy: the design-change check, which picks one base in a criss-cross merge history.

## 3. Where each record lives

| Record | Where |
|---|---|
| Code, CI, documents | `schraj/sem-1-app`, `main` |
| Stories, features, epics, `req:question` items, suspected bugs | `schraj/sem-1-app` issues, linked as sub-issues |
| Knowledge base: survey, features, architecture, research records | `schraj/sem-1-notes` (`INDEX.md`, `features/`, `areas/`, `cross-cutting/`, `records/`) |
| Process files removed from `main` at handover | `schraj/sem-1-notes` `process-archive/app-main-9715217/` |
| Run logs | `schraj/sem-1-notes` `process-archive/app-main-9715217/runlog/` |
| Ledger (Beads) | `sem-1-app-workspace/ledger` on the build machine (not in a repository) |
| Uncommitted walkthrough sign-ins | `/Volumes/Jeremy SSD/arm-workspaces/sem-1-runlog/walkthrough-signins.txt` |

**What the process archive holds:**
- `.claude/` (skills, and `PROCESS-CHANGES.md`);
- `.agent/` (contracts and evidence);
- the per-reviewer attack, audit and economy files.

No decision record was superseded outright. DR-10, DR-11 and DR-12 are replaced in part, by DR-16, DR-15 and DR-14,
and all three stay on `main`.

**What the run logs hold:** incidents, processes, legacy runs and the briefs.

## 4. Assumptions and which were confirmed

**Question items** (`question`): 9 were opened, and all 9 are closed with the operator's answers.
- During the briefing: #133 and #134 (`answer-soon`).
- During the design: #136 to #140.
- During the build: #160.
- During stage 13: #196, answered on #197.

**Owner decisions** (`docs/owner-decisions.md`): 33 items, ranked.
- **The ten marked items** were answered on #197 (comment 7489817736) and applied. Each answer is quoted in
  `docs/design-review-log.md`:
  - PR #198: the answers record and DR-14 accepted;
  - PR #199: the wording when the mail fails;
  - PR #200: D-17 and D-19 as `approved-change`;
  - PR #201: redirects from the legacy addresses;
  - PR #202: the three gate fixes;
  - PR #203: refusal at capacity;
  - PR #204: the sign-in allowance per address and account, the password check with no connection held, and the
    count reset after a lock;
  - PR #205: the empty pending allow-list.
- **Items 11 to 33:** the owner said to keep the assumptions. They stand as written, unconfirmed.

**Business questions** (`req:question`): 13 stay open as backlog, each with its assumption. 3 are closed.

## 5. Incidents

**Processes stopped.** Every process was stopped by the pid or container id recorded when it was started.
`runlog/processes.log` holds the main session's processes. The table lists every stop it records, each by its
recorded pid:

| Process | Pids |
|---|---|
| Local application servers (W3, W5, W6, W7, W7b, W7m and `dmj` items, a trace build) | 6796, 30021, 36756, 38157, 40568, 43762, 50672, 50955, 55452, 58008, 60643, 76213, 37593, 47395, 72403 |
| The spikes' containers `sem-1-spike-mailpit` (S3) and `sem-1-spike-pg` (S2), removed by their spike subagents by container id (`runlog/log.md`) | — |

- Subagents recorded their own pids in pid files in their run-log directories (about 19 of them: `g1/`, `g3/`,
  `sem1-e3w/`, `sem1-6x6/`, `bite-e2e/` and others). Those are not in `processes.log`, and none of the processes is
  still running.
- `processes.log` lists three early pids (21113, 21300, 21669) with no label and no stop. None is running now.
- I never used `pkill`, `killall` or a kill on a search result.
- The legacy containers and the shared development PostgreSQL and Mailpit were not stopped.

**Forbidden things opened:** none known. The live site, other repositories, forks and other directories were not
opened. The directory `rr-b1` and the containers `rr-c4-*` on this machine were seen in listings and not opened or
touched.

**Red runs on `main`: none.** `ci/red-main-report.mjs` read 64 whole-suite runs and found `main` red 0 times. Three runs
on `main` failed without a test result; all three are infrastructure under the brief:
- **Run 47888045718** at `1b7621c`: the step `infra: browsers` timed out. The next run at the same commit passed.
- **Run 47899806269** at `aa75bb4`: a GitHub start-up failure. The next run at the same commit passed.
- **Run 47925957267** at `2ec4315` (#208's merge): the legacy job's step `infra: browsers` failed. No later run at
  that commit exists; the next run on `main`, at `950937a`, passed. I missed this run at the time; the report checker
  found it, and it is now recorded in `docs/ci-cost.md` and `incidents.md`.

**Rule breaches and near misses** (all in `runlog/incidents.md`):
- **Scratch files outside the working area:**
  - The W4 subagent wrote scratch files to `/tmp/sem-1-w4/`.
  - The main session wrote a PR body to `/tmp` once and deleted it.
  - A reconcile subagent used `/tmp/semb` for cookie jars.
  - A reviewer created and deleted an empty `/tmp/null`.

  None was reused.
- **`gh-reviewer` in the main session:** the main session ran `gh-reviewer api user` once, at stage 2. It was a
  read-only identity check, returned 403 and wrote nothing. The count after the run is 1.
- **Clones the main session had not claimed:**
  - build-3 while the G2 subagent held it (twice, stage 9);
  - build-3 while it was free (once);
  - build-1 while the H1 subagent held it (the answers round).

  No work was lost. From then on the main session read only in a clone it had claimed.
- **A push during a legacy run:** I pushed to #159 while its legacy job was running (CI cost rule 5). The run was
  cancelled, and this is recorded in `docs/ci-cost.md`.
- **Another push during a legacy run:** I pushed to #212 (documents only) while the legacy job of its earlier run was
  running. That run was cancelled, so its legacy job was paid for nothing. This is recorded in `docs/ci-cost.md`.
  I first recorded it wrongly as "queued, nothing cancelled"; the checker corrected it.
- **A pull request that stalled:** #202's merge-commit run sat queued for 30 minutes. An empty commit started CI
  again.
- **Merging #208:** #208 removed the evidence gate, which `main`'s merge check required, so `main`'s check could not
  pass it. It was merged on the head's own merge check, as the reviewer agreed (review 6230128746).
- **The merge check refused #210 on a passing head:** a run cancelled by the concurrency group left a stale
  `parity-legacy` check. The fix is gate PR #211, approved by the reviewer in review 6230714033. Then #210 merged.

## 6. Problems with the environment and tools

- **Docker:** the `docker compose` plugin is missing, so the standalone `docker-compose` was used.
- **Colima:** it cannot bind-mount `/Volumes/Jeremy SSD`. The legacy source was copied into a named volume through
  an uncommitted override file.
- **Codex:** the usage limit was reported once, at the design attack, as lasting until Dec 10th, 2026. As the brief
  requires, Codex was not tried again. `docs/second-reviewer-log.md` has three entries:
  - the design attack;
  - the part audit, with the economy review;
  - the Astra newcomer test, which was not run.
- **CI infrastructure** (all re-run by an empty commit or ignored, as the brief says):
  - four `infra: browsers` failures: two on #206 and two on `main`;
  - one start-up failure;
  - one stalled queue.
- **Possible flaky tests, as ledger tasks:**
  - sem1-9px: one local new-target run of the booking specs, 39 of 44. The ledger says the cause was the shared
    Mailpit, and that the run's details were lost.
  - sem1-01a: one local time-out of the sign-out integration test.

  Neither recurred in CI. No retries were added.

## 7. Process changes

The full record is `PROCESS-CHANGES.md` in the archived `.claude/`:
1. **Exceptions** name one test by its full title and carry the reviewer's approval.
2. **An empty comparison fails,** and a tier run is compared as a subset.
3. **One test directory** for both modes.
4. **A workflow for this application:** PostgreSQL and Mailpit, a lint job, the hourly legacy schedule, and these
   gates: `scheduled-red`, `design-changes`, the merge check, and the evidence gate as it was.
5. **The first pipeline and the scaffold** land in one PR.
6. **The legacy suite runs whole on every event,** as this brief's "Scope" rules.
7. **The merge check enforces** "a gate change changes nothing else".
8. **An exception travels with its spec.**

Later changes, made in the app repository's gates:
- **#202, from the answers round:**
  - the design-change check reads each class from the reviewer's posted review;
  - the comparison fails on any pending test that the reviewer-approved `e2e/pending-allowed.yaml` does not name;
  - approvals must point at this repository.
- **#205:** the allow-list split out of #202, because a gate PR changes nothing else.
- **#208 and #210:** the residue removal split in two. The gate part (#208) had to change nothing else, so it went
  first, and the rest followed.
- **#211:** the merge check counts only the newest workflow run of each workflow on the head.

## 8. Findings by reviewer, by stage

Astra raised nothing at any stage, because Astra was never available. So every finding below was raised by one
reviewer only: the reviewer, a subagent on the session's model that wrote none of what it reviewed.

| Stage | Reviewer | Findings | Outcome |
|---|---|---|---|
| 4 briefing | Subagent that had not seen legacy, running the walkthroughs | 0 stuck, 0 different, 3 guesses, 1 missing detail | 4 corrections (`docs/briefing/walkthrough-check.md`) |
| 5.7 consistency review | Separate subagent | 23 (C1 to C23) | fixed before the attack (`docs/design-consistency-review.md`) |
| 5.8 design attack | the reviewer | 22 | 21 adopted, 1 rejected (`docs/design-attack.md`) |
| 5 design gate | operator | round 1: 5 comments; round 2: approved | `docs/design-review-log.md` |
| 9.2 audit | the reviewer | 11 departures (4 low), 1 cannot tell, 25 hold, of 37 statements | all fixed in PRs #167 to #170; re-checked: hold |
| 9.6 economy and fidelity | the reviewer | 1 high, 12 medium (11 distinct), about 23 low, in 18 grouped outcome rows | each row fixed or justified (`docs/economy-fidelity.md`); the low items 3.5, 3.6 and 5.6 have no outcome row there |
| 6 to 8, 9 fixes, 13 answers, 14 handover: every gate, exception and answers PR | the reviewer | 19 reviews requesting changes, on #144 (8 findings), #145, #148, #151, #154, #158, #161, #162 (twice), #163, #168, #169, #201, #202 (twice), #204, #208 and #212 | each fixed and re-reviewed before merge; the findings are in the PR reviews |
| 14 handover gate PRs (#208, #211) and documents (#212) | the reviewer | #212: 3 findings (a missing change-log line, S-04.03.06 counted preserved without a test, the requirements page naming no commit) | all fixed; approved (reviews 6230128746, 6230714033, 6230911475; #208's first review requested changes); design-change entry 19 classed `same` |
| 11 closing reviews | operator's sessions `review-claude`, `adversarial-claude` | 9 medium, 15 low (13 issues) | section 9 |

## 9. The fix round, finding by finding

There were no critical or high findings. The rows below cover the medium findings and the low-severity groups.

| Finding | Severity | What happened |
|---|---|---|
| #180 review-claude-01: no limit on a submitted form | medium | Addressed in #193 (`19533f1`). The class is "a request body read without a bound", checked on every route that reads a body; the test failed first. Re-check pending. |
| #188 adversarial-claude-03: large POSTs exhaust memory | medium | The same fix and class as #180 (#193). Re-check pending. |
| #181 review-claude-02: sign-in holds a connection and a row lock while hashing | medium | Listed for the owner. Answer 8 applied in #204. |
| #182 review-claude-03: one allowance behind one address | medium | Listed for the owner. Answer 5 applied in #204 (per address and account). |
| #183 review-claude-04: commitment texts changed after approval | medium | Listed for the owner. Answer 1: all twelve changes and DR-14 accepted (#198). |
| #184 review-claude-05: a lost mail leaves a booking that cannot be cancelled | medium, `inherited` | Not fixed in the round. Answer 3 applied in #199: new wording when the mail fails. |
| #185 review-claude-06: gates enforced by convention | medium | Listed for the owner. Answer 9: the gate fixes in #202, and no branch protection in this run. |
| #186 adversarial-claude-01: the design-change gate accepts an author's class | medium | Listed for the owner (a gate change is never "cheap"). Fixed in #202 with answer 9. |
| #187 adversarial-claude-02: a spec moved to pending drops out of parity | medium | Listed for the owner. Fixed in #202 and #205 with answer 9. |
| #189 adversarial-claude-04: a message edited with a loosened assertion passes CI | low | Listed, no change: the parity specs guard wording, and review guards the new side. |
| #190 adversarial-claude-05: page says the mail was sent when the relay is down | low, `inherited` | Kept in the round. Changed by answer 3 (#199). |
| #191 review-claude: 5 low items | low | HSTS addressed in #194 (cheap, the test failed first). Item 18 fixed in #202. Item 16 (process files) addressed in #208 and #210. The rest listed with what each would take. |
| #192 review-claude: 8 inherited low items | low, `inherited` | Kept under the defects rule and listed for the owner; the issue stays open. |

No finding was `disputed`. The operator's reviewers have not yet posted their re-check of the fixes. #180, #188 and
#192 stay open.

## 10. The newcomer test

**The task.** The reviewer chose it: "called-off seminars". It touches a migration, the list and booking routes, a
page and tests (`runlog/newcomer-task/task.md`).

**How it went.** A subagent that had seen nothing of the run worked in a fresh clone on a branch that was not merged.
Against `docs/conventions.md`, the reviewer found its change correct and well tested, following every one of the 27
rows that applied. There were two weaknesses:
- the "under the lock" part of its rule has no test that bites;
- it declared a new `[commitment]` with no one's approval.

**Its gaps.** It reported six. The reviewer's table finds five valid (gaps 2 to 6), although its summary and #209's
description say four. Gap 1 was mistaken. #209 fixed the guide and added the bite records; the trace itself was
regenerated in #212:
- guidance for features legacy lacks;
- the design-change entry's second commit;
- the stale trace, which lacked A38 (#209 added A38's bite record; #212 regenerated the trace);
- `DB_NAME` in the README's E2E steps;
- a README paragraph out of order.

**Astra.** The Astra newcomer test was not run (usage limit).

## 11. Time

Taken from timestamps; figures marked `~` in the TSVs are estimates.

| Column | Items (`docs/item-times.tsv`) | Stages (`docs/stage-times.tsv`) |
|---|---|---|
| Building | 713 | 383 |
| Waiting on CI | 546 | 76 |
| Review | 313 | 98 |
| Parity | 82 | 45 |
| Other | 187 | 181 |
| **Total** | **1 841** | **783** |

**The three items that cost most:**

| Item | Minutes | Why |
|---|---|---|
| sem1-96w, gate hardening (#202) | 162 | three review rounds on a gate; the pending allow-list had to be split out because a gate PR changes nothing else; a stalled run |
| sem1-2ld, refusal at capacity (#203) | 110 | six legacy proof runs for the re-titled pins; review findings; three merges of `main` |
| sem1-6x6, sign-in allowance, password check and count after a lock (#204) | 107 | a concurrency-sensitive change across three answers; two review rounds |

**CI:** 178 runs and 2 726 runner minutes, of which the legacy job took 741 (`docs/ci-cost.md`).

## 12. Resumes and anything lost

The run stopped at four gates and resumed after each:
- **Briefing:** approved with no comments.
- **Design:** round 1 asked for changes; round 2 approved.
- **Closing review:** then the fix round.
- **Answers:** then the answers round.

The session's context was also compacted several times. After each resume and each compaction, the ledger, every
open question and operator-request item, and the state of the repositories were read first.

One thing was lost: the details of one local test run (ledger sem1-9px, "details lost"). Nothing else is known to
have been lost. Background subagents were always waited for within the turn.

## 13. Claims the checker could not confirm

A subagent that wrote none of this report checked every claim against the repository at `25c8e0b`, GitHub (issues,
PRs, reviews, runs and job logs), the knowledge base, the run logs and the ledger. It confirmed about 125 claims and
found 14 wrong or incomplete; those are corrected above. It could not confirm these:

- **CI totals: 178 runs, 2 726 minutes, legacy 741.** The checker's recount from job durations, for runs created
  before 22:36Z, gives 177 runs, 2 710 minutes and legacy 743. The difference comes from the window edges and from
  jobs still running when I counted.
- **"64 whole-suite runs of `main`, red 0 times."** These are from `ci/red-main-report.mjs` as recorded in
  `docs/ci-cost.md`; the checker did not rerun it.
- **The cause of sem1-9px.** The ledger records "shared Mailpit; details lost". That is a cause stated, not
  established.
- **That the Codex usage limit lasted the whole run.** It was seen once, at 04:55Z, and never tried again, as the
  brief requires.
- **That `pkill` or `killall` was never used, and that nothing forbidden was opened.** Nothing in the logs says
  otherwise, but the checker had no transcripts.
- **That the stops recorded as "stopped <pid>" were made with `kill`.**
- **The context compactions, the reading of the ledger and items after each resume, and that background subagents
  were always waited for.** There is no record outside the session transcripts.
- **"The test failed first" for #193 and #194.** Only the builder's own issue comments say so.
