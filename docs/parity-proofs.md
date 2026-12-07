# Proof of the parity specs on legacy (stage 7)

Every spec of the build scope passed on legacy three times running before any of the code it tests was written. This
file records those runs. True at commit `0b3e8b6` (branch `e2e/parity-specs`); later runs are in CI.

**How the runs were made.** Each run used one local legacy instance started from `schraj/seminars-legacy-env` (legacy
code at `cd6344d`). The seeded state was restored first (`scripts/reset.sh`). Then
`E2E_PENDING=1 npx playwright test --project=legacy` ran with no retries. A lock kept to one writer at a time. Each
run appended a line to the run log kept outside the repository: UTC time, commit, files, exit status and counts. The
lines below are copied from that log. The `@new-only` tests (7) are not run on legacy: each is the corrected behaviour
of a defect whose legacy pin is in the same file.

## Per spec file, as written

Three groups of features were written in parallel, each in its own worktree, and proven at its own commit:

| Spec files | Tests on legacy | Commit | Three passing runs (UTC, 2026-12-07) |
|---|---|---|---|
| F-02.01, F-04.01, F-04.03 | 37 | `6322d0d` | 07:30:59, 07:31:20, 07:31:41 (37 passed each) |
| F-01.01, F-01.02, F-01.03 | 45 | `1676ed6` | 07:37:08, 07:37:49, 07:38:30 (45 passed each) |
| F-03.01, F-03.02, F-03.03 | 62 | `3039dd0` | 07:44:28, 07:46:03, 07:47:38 (62 passed each) |

The scaffold's smoke test (`e2e/specs/F-01.01-sign-in.spec.ts`, 1 test) runs in every CI run on both sides since #144.

## The whole suite, after merging the groups

The groups were merged and their shared helpers moved into one place (`e2e/support.ts`, commit `3d9fcaf`). The whole
suite was then proven again, three times. A fourth run was made at the head of this pull request:

| Commit | Tests | Runs (UTC, 2026-12-07) |
|---|---|---|
| `3d9fcaf` | 145 | 07:55:14, 07:57:52, 08:00:28 (145 passed each, 2.6 min) |
| `0b3e8b6` | 145 | 08:05:15 (145 passed) |

Tests per file on legacy at `0b3e8b6`:

| File | Tests | `@new-only` (not run on legacy) |
|---|---|---|
| `pending/F-01.01-sign-in.spec.ts` | 30 | 3 |
| `pending/F-01.02-sign-out.spec.ts` | 6 | 0 |
| `pending/F-01.03-signed-in-state.spec.ts` | 9 | 0 |
| `pending/F-02.01-seminar-list.spec.ts` | 15 | 0 |
| `pending/F-03.01-booking.spec.ts` | 32 | 1 |
| `pending/F-03.02-confirmation-mail.spec.ts` | 13 | 0 |
| `pending/F-03.03-cancel.spec.ts` | 17 | 2 |
| `pending/F-04.01-settings.spec.ts` | 7 | 0 |
| `pending/F-04.03-every-page.spec.ts` | 15 | 1 |
| `specs/F-01.01-sign-in.spec.ts` | 1 | 0 |

F-04.02 (the administrator's SQL) has no spec file. Specs may not run SQL on legacy, so its criteria are held at
other test levels, listed in `e2e/COVERAGE.md`.

## Failed runs before the proofs

Failed runs during writing were the specs or the driver being wrong, not legacy. They are kept here so the record is
complete:
- F-01.01, 07:32:10: 2 failed. The destination outcomes; see the story change below.
- The e03 group, 07:35:08 to 07:40:14: up to 35 failed. Mail was read by clock time, and the mail catcher's clock
  differs from the runner's. Mail is now read after a mark of the mailbox.

Each fix happened before the three-run proof of its group.

**One story was wrong:** S-01.01.11 AC4. An empty destination redirects to the empty address. In a browser that
shows as an empty page. The criterion was corrected (knowledge base record R-302) and republished on its issue.

## Part review (stage 9): the A31 browser check and the header check (fix group G3)

The A31 check ends every test (`e2e/fixtures.ts`), so the whole legacy suite was proven, not only the changed file.
The new header check is `@new-only` and does not run on legacy. Lines copied from the run log (the `+dirty` mark is
this branch's uncommitted work, the change these runs prove):

```
2026-12-07T11:12:21Z  5041880+dirty  e2e/specs/F-04.03-every-page.spec.ts  exit=0  17 passed (10.9s)
2026-12-07T11:14:59Z  5041880+dirty  (whole suite)                         exit=0  148 passed (2.6m)
2026-12-07T11:17:31Z  5041880+dirty  (whole suite)                         exit=0  148 passed (2.5m)
2026-12-07T11:20:08Z  5041880+dirty  (whole suite)                         exit=0  148 passed (2.6m)
```

## Part review (stage 9.3): a second confirmation from an earlier copy of the cancel page

The bite checks found that "confirming a second time, by reloading after cancelling" sends no second confirmation on
the new application (a reload asks for the page again, D-17). The new test in F-03.03 sends it from a copy of the page
still open in another tab, and the driver gained two actions for that, so the changed file was proven three times and
the whole suite (`e2e/specs/`) once. Lines copied from the run log:

```
2026-12-07T12:59:41Z  eaa0493  e2e/specs/F-03.03-cancel.spec.ts  exit=0  18 passed (37.4s)
2026-12-07T13:00:18Z  eaa0493  e2e/specs/F-03.03-cancel.spec.ts  exit=0  18 passed (37.1s)
2026-12-07T13:00:56Z  eaa0493  e2e/specs/F-03.03-cancel.spec.ts  exit=0  18 passed (37.3s)
2026-12-07T13:03:36Z  eaa0493  e2e/specs/ (whole suite)          exit=0  147 passed (2.6m)
```

The same branch moved the mail header helper of F-03.02 into `e2e/support.ts` (economy finding 4.9; the header values
now come from the driver's one parse). No assertion changed, but the spec file did, so it was proven three times:

```
2026-12-07T13:06:11Z  09228aa  e2e/specs/F-03.02-confirmation-mail.spec.ts  exit=0  12 passed (16.4s)
2026-12-07T13:06:28Z  09228aa  e2e/specs/F-03.02-confirmation-mail.spec.ts  exit=0  12 passed (16.5s)
2026-12-07T13:06:45Z  09228aa  e2e/specs/F-03.02-confirmation-mail.spec.ts  exit=0  12 passed (16.2s)
```
