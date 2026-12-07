# Staff Development Seminars

A rewrite of the legacy PHP seminar-booking site in TypeScript: React Router (framework mode, rendered on the server)
hosted in Express, with PostgreSQL. A member of staff signs in, sees the seminars, books a place, gets a confirmation
mail with a cancel link, and cancels from that link. What it must do, and why it is built this way:

- `requirements/requirements.md`: the stories (`S-…`), the questions (`Q-…`) and the legacy defects (`B-…`);
- `docs/domain-briefing.md`: the application, walked through on legacy, with screenshots;
- `docs/system-design.md` and `docs/decisions/`: the approved design, its rules (`A1`, `A2`, …) and decisions;
- `docs/quality-requirements.md`: what holds beyond the pages (`QR-…`).

Every page of legacy is built: signing in and out, the seminar list, the booking form and its confirmation mail, and
cancelling from the link in that mail. `docs/differences.md` lists every way it differs from legacy.

## Run it locally

You need Node 26 (`.nvmrc`) and Docker with `docker-compose`.

```sh
docker-compose -f compose.dev.yml up -d   # PostgreSQL on localhost:55432, Mailpit on localhost:51025 (web: http://localhost:58025)
cp .env.development .env                  # the local configuration; never use these values for a live install
npm ci
npm run migrate                           # creates or updates the tables
npm run reference-data                    # the five site settings, where missing; no accounts
npm run sample-data                       # test copies only: replaces everything with legacy's sample data
npm run dev                               # http://localhost:3000/sign-in
```

If a port in `compose.dev.yml` is already taken (another copy of this project's containers, for example), either use
those running services, since `.env.development` points at them, or change the host ports in `compose.dev.yml` and
the matching values in `.env` (`DATABASE_URL`, `SMTP_PORT`), and for the end-to-end run `DB_SERVER_URL` and
`SMTP_PORT`. `npm ci` on npm 11 may say that the install scripts of `argon2`, `esbuild` and `fsevents` were not run:
their prebuilt binaries are used, and nothing needs approving.

The sample data has legacy's twelve sample accounts (passwords in `scripts/sample-data.ts`, for example
`anna.berg@example.org` / `bergen22`) and eight seminars dated from today. It refuses to run unless
`ALLOW_SAMPLE_DATA=yes`, which only the local configuration sets.

For a live install, start from `.env.example` instead: every variable is described in `docs/system-design.md`
section 6.3. The application refuses to start when a required value is missing or unsafe.

**Reach the application only at its configured address, `SITE_URL`.** A form (sign-in, booking, cancel) sent from any
other origin is refused with a plain-text 403, so `http://127.0.0.1:3000` does not work when `SITE_URL` is
`http://localhost:3000/`. The application logs the origin it expects when it starts. When `SITE_URL` is https and
a proxy ends TLS in front of the application, set `TRUST_PROXY` to that proxy's address or hop count; otherwise the
session cookie is never set, and the application warns about it at start.

`npm run build` then `npm start` runs the production build. `npm start`, the scripts and the development server run
the TypeScript sources through `tsx`, which is why `tsx` is a runtime dependency rather than a development one.

## Administration

As in legacy, accounts, seminars and settings are kept with SQL (`psql "$DATABASE_URL"`); only passwords differ,
because they are stored as hashes:

```sql
INSERT INTO accounts (email, password_hash, name, department) VALUES ('jo.bloggs@example.org', '-', 'Jo Bloggs', 'Finance');
INSERT INTO seminars (title, seminar_date, start_time, room, capacity, description)
  VALUES ('Effective Meetings', '2027-02-03', '10:00', 'Library Seminar Room', 20, '');
UPDATE settings SET value = 'Staff Training' WHERE name = 'site_name';    -- shows on the next page
UPDATE accounts SET failed_logins = 0 WHERE email = 'jo.bloggs@example.org';  -- clears a lock
DELETE FROM sign_in_limits WHERE key = 'rlflx:192.0.2.10 ' || encode(sha256(convert_to('jo.bloggs@example.org', 'UTF8')), 'hex');  -- clears one account's block from an address
DELETE FROM sign_in_limits WHERE key LIKE 'rlflx:192.0.2.10 %';  -- clears every block from an address
```

Then set the account's password; it is asked for, never typed on the command line:

```sh
npm run set-password -- jo.bloggs@example.org
```

Until then the account cannot sign in. The seminar date is a real date (`YYYY-MM-DD`): the database refuses anything
else.

Failed sign-ins are counted per client address and account address together, so one person's failures block only
that account's sign-in from that address, never a colleague's. A block is named in the log line
`sign-in refused: address blocked for one account (192.0.2.10)`, which gives the client address and not the email
(an IPv6 address is counted by its /64, as the log line gives it). The row's key is `rlflx:`, that address, a space,
and the SHA-256 in hex of the account address as typed, trimmed and lower-cased, as the first `DELETE` above computes it.

## Test it

```sh
npm run typecheck
npm run lint            # includes the project's rules (A31-A37 in the design)
npm test                # unit and integration tests (vitest; needs the compose.dev.yml database, or DB_SERVER_URL)
```

Each integration test file creates its own randomly named database on `DB_SERVER_URL` and drops it afterwards, so
test runs from several checkouts never collide.

The end-to-end suite runs the same specs against legacy and the new application (`e2e/`, Playwright):

```sh
npx playwright install chromium
npm run build
rm -f reports/seminars.pids                                         # the script appends: start from an empty file
DB_NAME=seminars_e2e_mine APP_PORT=3100 APP_PIDFILE=reports/seminars.pids ci/start-app.sh   # a fresh database and the app on :3100
NEW_BASE_URL=http://localhost:3100 npm run e2e:new
kill $(cat reports/seminars.pids)                                   # stop the app by the id it recorded
```

The end-to-end application uses the same PostgreSQL server and the same Mailpit as `compose.dev.yml`, and runs beside
a development server on :3000 without trouble. `ci/start-app.sh` drops and recreates the database named by `DB_NAME`
(a plain name of your own); without it, it uses `seminars_e2e`, so a second checkout's run would destroy the first's
database: give each checkout its own `DB_NAME` and `APP_PORT`.

`npm run e2e:legacy` runs the suite against legacy at `http://localhost:8480` (mail at `:8481`); no address variable
is needed. Start legacy with `schraj/seminars-legacy-env` (its README); its seeded sign-in is
`anna.berg@example.org` / `bergen22`. A legacy instance is one shared, changing database: run one suite at a time
against it, and restore its seeded state first with that repository's `scripts/reset.sh`.

`npm run trace` regenerates `docs/trace.md`: each numbered statement and quality requirement against the tests
that carry its number (`[A12]` in a unit or integration test's title, `@A12` in an e2e spec's Playwright tag).

## Continuous integration

`.github/workflows/ci.yml`: backend, frontend and lint on every event; the new-target suite on every pull request (its
tier when the repository variable `E2E_TIERS` is `on`) and on every push to `main`; the whole suite on legacy on
every pull request, every push to `main` and hourly when `main` has moved; and the comparison of the two. Before merging, run `node ci/merge-check.mjs <pull
request number>` by itself and act on its exit status.
