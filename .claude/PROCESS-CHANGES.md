# Process changes in this run

Changes to the process skills (`.claude/skills/`), each with its reason. The changed skills are copied here as they
were used.

## 1. parity-e2e: exceptions name one test by its full title and carry the reviewer's approval

`scripts/parity.py`, `templates/e2e/parity-exceptions.yaml`, `references/parity-contract.md`.

- **Before:** an exception matched a story id or any fragment of a title, and its kinds were `legacy-bug`,
  `approved-change`, `legacy-only` and `new-only`.
- **Now:** an exception matches exactly one test by its full title. Its kinds are the four the brief allows. It
  carries the URL of the reviewer's approving review, which CI checks (`ci/check-exception-approvals.py`).
- **Why:** the brief requires each exception entry to name one test by its full title, to be approved by the reviewer
  and not by its author, and to use only its four kinds. A story-id match would excuse every test of a story.

## 2. parity-e2e: an empty comparison fails; a tier run is compared as a subset

`scripts/parity.py compare`: zero tests compared exits 1. `--subset-of new` compares only the tests the new target ran.

- **Why:** the brief says "Zero tests is a failure … in the comparison". With two tiers on, a pull request's new-target
  run is its tier. Without the subset option, every test outside the tier would read as a regression.

## 3. parity-e2e: one test directory for both modes

`templates/playwright.config.ts`: `testDir` is always `e2e`, and `testMatch` selects `specs/` (and `pending/` with
`E2E_PENDING`).

- **Why:** with `testDir: e2e/specs` normally and `e2e` in pending mode, the same test is reported as
  `F-01.01-sign-in.spec.ts` on one target and `specs/F-01.01-sign-in.spec.ts` on the other. Nothing would ever pair.

## 4. ci-pipeline: the workflow for this application and this brief

The template `templates/workflows/ci-node.yml` assumes SQL Server, npm workspaces, smtp4dev, a nightly legacy run on
Windows, a parity comparison only when the whole legacy suite runs, and no lint job. The workflow used here
(`templates/workflows/ci-node-postgres.yml`, the copy of `.github/workflows/ci.yml`) differs as follows:

- **Services and layout:** PostgreSQL 17 and Mailpit as service containers (trust authentication on the runner, so
  no database secret is needed), and one npm package.
- **Lint job:** `lint` is its own job. The legacy job waits for backend, frontend and lint ("cheap first").
- **Legacy schedule:** legacy runs hourly, and only when main has moved since the last passing scheduled run
  (`ci/e2e-plan.mjs`).
- **Legacy on pull requests:** a pull request that changes `e2e/` runs the spec files it changes plus the spec files
  that import what it changes (an import graph in `ci/e2e-plan.mjs`). The template ran the whole suite for any
  non-spec change.
- **Comparison on every pull request:** without a legacy run of its own, it uses the legacy report of main's last
  passing whole-suite run and names it (`ci/merge-reports.py`). When main has no such report yet, the plan runs the
  whole legacy suite.
- **Gates:**
  - `scheduled-red` (`ci/scheduled-red.mjs`) opens a bug item when a scheduled run fails, naming the pull requests
    merged since the last passing one.
  - `design-changes` (`ci/design-change-check.mjs`) checks that each commit changing the approved design is named
    in `docs/design-changes.md`.
  - The evidence gate runs on every pull request that changes code. Such a pull request must change
    `.agent/contract.yaml` (`ci/pr-kind.mjs`); a documents-only pull request needs no contract.
- **Zero tests:** `--pass-with-no-tests` is removed, so a shard with zero tests fails.
- **Merge rule:** `ci/merge-check.mjs <pr>` checks it.
- **Hooks:** the `wait-db.sh`, `db-up.sh` and `legacy-up.sh` hooks are not used. Service health checks and the
  composite action `schraj/seminars-legacy-env@v1` replace them.
- **Why:** each item is a rule of the brief ("CI cost", "CI tiers", "The merge rule", stage 9.5) or a fact of this
  application (PostgreSQL, one package, legacy on `ubuntu-latest`).

## 5. The first pipeline and the scaffold in one pull request

The brief says a pull request that changes a gate changes nothing else. The first pipeline cannot be proven green
without an application to build and a spec to run. A code pull request also cannot merge without the pipeline. So
the pipeline and the scaffold land together, once, and a reviewer that wrote neither reviews them under its own
identity. Every later gate change is a pull request of its own.

## 6. The legacy suite runs whole on every event, not by changed spec

The skill's plan runs the legacy suite on a pull request only for the spec files it changes, and otherwise compares
with the last whole-suite report from `main`. This project's brief overrides that ("Scope": legacy starts in seconds,
so run the whole legacy suite on every pull request and every push to `main`, as well as on the schedule). So
`ci/e2e-plan.mjs` plans the whole legacy suite on every event except an idle scheduled run, every comparison reads
the legacy report of its own run, and the baseline artifact and the changed-spec selection are removed. The merge
check requires a passing legacy job on every pull request. Found by the reviewer on PR #144.

## 7. The merge check enforces "a gate change changes nothing else"

`ci/merge-check.mjs` refuses a pull request that changes a gate together with anything but the gate's own tests, its
wiring in `package.json`, the work item's contract, and (beside the exceptions file) the spec files the entries
name. The first pipeline is exempt (item 5). A scheduled run that failed only on infrastructure no longer blocks
merging; the run before it decides.

## 8. An exception travels with its spec; the merge check's rule 6 does not count the exceptions file as a gate

`ci/merge-check.mjs` (PR #153): a pull request that changes `e2e/parity-exceptions.yaml` needs the reviewer's approving
review on its head (rule 5), and may carry the work item's code and specs beside it. Item 7's rule 6 had counted the
exceptions file as a gate, so a work item that moves a spec into the suite with its exception could never merge,
although the brief has the exception travel with the spec it names. The gate paths of rule 6 are
`.github/workflows/`, `ci/`, `.agentic/` and `e2e/lint/`. Found when W3 (sign-in) was ready to merge.
