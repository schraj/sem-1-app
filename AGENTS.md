# AGENTS.md

True at commit `38f4b49` (`main`, the last code change). Read this first; `README.md` has the full run instructions.

## What this is

Staff Development Seminars: a TypeScript rewrite of a legacy PHP seminar-booking site (legacy code at `cd6344d`).
A member of staff signs in, sees the seminars, books a place, gets a confirmation mail with a cancel link, and cancels
from that link. React Router 8 in framework mode, rendered on the server, hosted in Express 5 (`server/app.ts`),
PostgreSQL, Node 26. It must do what legacy does: every way it differs is listed in `docs/differences.md`. The same
Playwright suite runs against legacy and this application, and CI compares the two.

## Commands

```sh
docker-compose -f compose.dev.yml up -d   # PostgreSQL :55432, Mailpit :51025 (web :58025)
cp .env.development .env && npm ci
npm run migrate && npm run reference-data && npm run sample-data
npm run dev                               # http://localhost:3000/sign-in  (anna.berg@example.org / bergen22)
npm run typecheck                         # react-router typegen + tsc
npm run lint                              # ESLint with the project rules (A31-A37) + the spec lint
npm test                                  # unit + integration (vitest; needs the compose.dev.yml database)
npm run build                             # production build
npm run trace                             # regenerates docs/trace.md from the test titles
```

End-to-end (README "Test it"): `npm run build`, `rm -f reports/seminars.pids`, `DB_NAME=<own name> APP_PORT=3100
APP_PIDFILE=reports/seminars.pids ci/start-app.sh` (it recreates that database; the default `seminars_e2e` is shared),
`NEW_BASE_URL=http://localhost:3100 npm run e2e:new`, `kill $(cat reports/seminars.pids)`. Reach it only at `SITE_URL`.

## The conventions that matter most

All of them, each with a file to copy and its check: `docs/conventions.md`.

1. Rules and data access live in server-only domain functions under `server/<area>/*.server.ts`; a route's loader
   or action only reads the request, calls one of them, and renders or redirects (A37, DR-02).
2. Only `server/db/` queries the database, always parameterised; multi-statement writes use `withTransaction` (A32, A33).
3. Forms are `<Form reloadDocument>`, links are `<a>`: every request is a whole page (A31).
4. Legacy's wording, fields and steps, word for word; a form's result is the result page, not a redirect (A25).
5. The clock and dates only through `server/time/`; the environment only through `server/config/` (A34, A35).
6. Do not catch database errors in a route: unreachable database gives only legacy's sentence (A21); anything else
   is thrown and becomes the 500 failure page (A22). Both live in `server/http/errors.server.ts` and `app/root.tsx`.
7. Mail is composed in `server/mail/`, sent once after commit through the one TLS-requiring transport, never retried;
   links come from `SITE_URL` only (A17, A23, A24).
8. The session is reached only through `sessionContext`; booking pages list `bookingGate` first (A1, A5).
9. A schema change is a new file in `migrations/`; an applied migration is never edited (DR-03).
10. Settings are read on every request; nothing creates accounts but `sample-data`, which is for test copies only (A27, A28).
11. Test titles carry the numbers they hold (`[A12]`, `[QR-05]`, `[S-03.01.08]`; `@A12` tags in specs).
12. One spec file per feature in `e2e/specs/`; specs talk only to the `driver`; no retries, ever (`e2e/README.md`).

## Before a pull request

- Locally: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, and the E2E specs your change touches.
- CI (`.github/workflows/ci.yml`) must be green on the head commit: `backend`, `frontend`, `lint`, `e2e` (the
  new-application suite), `parity-legacy` (the whole suite on a fresh legacy, after the cheap jobs), `parity` (the
  comparison), `design-changes`. Do not push while `parity-legacy` is running unless it has already failed.
- Then run `node ci/merge-check.mjs <pull request number>` **by itself** (never piped); exit 0 may merge, 1 may not.
- Parity: a new or changed spec must pass on legacy (`npm run e2e:legacy`, or CI). A test only one side can run ends
  in `@legacy-only` / `@new-only` and has an entry in `e2e/parity-exceptions.yaml` by its full title, with its kind and
  `docs/differences.md` entry, approved by the reviewer's own GitHub review (not its author's); CI checks the approval.
- A commit changing `docs/system-design.md` or `docs/decisions/` needs a `docs/design-changes.md` entry naming it
  and the section or statement, written in a following commit of the same PR (a commit cannot name its own id);
  the reviewer classes it.
- A pull request that changes a gate (`.github/workflows/`, `ci/`, `.agentic/`, `e2e/lint/`) changes nothing else
  and needs the reviewer's approving review.

**E2E tiers are off:** the repository variable `E2E_TIERS` is deleted, so every pull request runs the whole E2E suite.
To turn them on: `gh variable set E2E_TIERS --body on`; a pull request then runs only its tier (the `@smoke` tests and
the spec files it changes; label it `e2e-full` for the whole suite), `main` runs the whole suite after each merge, and
a red `main` opens a `BROKEN: main is red` item that blocks merging (see `.github/workflows/ci.yml`, `ci/e2e-plan.mjs`).
It pays only when pull requests wait for E2E longer than for review.

## Do not change without asking

- An applied migration (add a new one instead). The pipeline's gates: `.github/workflows/`, `ci/`, `.agentic/`, `e2e/lint/`.
- A test's assertions to make it pass: a failing parity test means the application differs from legacy.
- `e2e/parity-exceptions.yaml` and `e2e/pending-allowed.yaml` (each entry needs the reviewer's approval).
- The decision and summary of an approved decision record in `docs/decisions/` (write a new record that replaces it).
- Behaviour a user sees that legacy has, even when it looks wrong.
- A new or changed `[commitment]` (design §16, §17): propose it on the PR; the operator approves it. A new rule
  is the next `A…` in §16, a builder's choice unless the owner makes it a commitment.

## Where to read, by task

| Task | Read first |
|---|---|
| Something that looks like a bug | `docs/differences.md` and the legacy bugs kept on purpose (`docs/system-design.md` §14, `docs/owner-decisions.md`) before fixing it |
| A feature legacy does not have | Only with the owner's approval: `docs/differences.md` (`approved-change`), a new story in `requirements/`, new `A…` statements (above), tests at integration level as parity cannot set it up (`e2e/COVERAGE.md`); `docs/conventions.md` "Differences" |
| Add a page or route | `docs/conventions.md` "Pages"; `app/routes.ts`, `app/routes/cancel.tsx`; design §6.1 |
| Change the mail | `server/mail/`; DR-07; A23, A24, A29; `e2e/specs/F-03.02-confirmation-mail.spec.ts` |
| Change sign-in or sessions | `server/auth/`, `server/session/`; DR-05, DR-10, DR-16; A2-A8 |
| Change the schema | `migrations/`, design §5, DR-03; `test/integration/schema.test.ts` |
| Add a parity spec | `e2e/README.md`, `e2e/lint/README.md`, `e2e/COVERAGE.md` |
| The design and its records | `docs/system-design.md` (§16 the numbered statements, §17 the commitments), `docs/decisions/`, `docs/design-changes.md` |
| The requirements | `requirements/` (`requirements.md`), `docs/requirements.html`, `docs/quality-requirements.md` |
| What the application is, on legacy | `docs/domain-briefing.md` |
| Which test holds a rule | `docs/trace.md` (`npm run trace`); bite checks: `docs/bite-checks.yaml`, `docs/conventions.md` "Tests" |
| CI | `.github/workflows/ci.yml`, `ci/`, `docs/ci-cost.md` |
| Configuration | `.env.example`, design §6.3, `server/config/config.server.ts` |
