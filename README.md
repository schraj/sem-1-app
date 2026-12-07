# Staff Development Seminars

A rewrite of the legacy PHP seminar-booking site in TypeScript: React Router (framework mode, rendered on the server)
hosted in Express, with PostgreSQL. A member of staff signs in, sees the seminars, books a place, gets a confirmation
mail with a cancel link, and cancels from that link. What it must do, and why it is built this way:

- `requirements/requirements.md`: the stories (`S-…`), the questions (`Q-…`) and the legacy defects (`B-…`);
- `docs/domain-briefing.md`: the application, walked through on legacy, with screenshots;
- `docs/system-design.md` and `docs/decisions/`: the approved design, its rules (`A1`, `A2`, …) and decisions;
- `docs/quality-requirements.md`: what holds beyond the pages (`QR-…`).

Built so far: the foundation and the sign-in form. Every other page comes in its own work item.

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

The sample data has legacy's twelve sample accounts (passwords in `scripts/sample-data.ts`, for example
`anna.berg@example.org` / `bergen22`) and eight seminars dated from today. It refuses to run unless
`ALLOW_SAMPLE_DATA=yes`, which only the local configuration sets.

For a live install, start from `.env.example` instead: every variable is described in `docs/system-design.md`
section 6.3. The application refuses to start when a required value is missing or unsafe.

`npm run build` then `npm start` runs the production build.

## Administration

As in legacy, accounts, seminars and settings are kept with SQL (`psql "$DATABASE_URL"`); only passwords differ,
because they are stored as hashes:

```sql
INSERT INTO accounts (email, password_hash, name, department) VALUES ('jo.bloggs@example.org', '-', 'Jo Bloggs', 'Finance');
INSERT INTO seminars (title, seminar_date, start_time, room, capacity, description)
  VALUES ('Effective Meetings', '2027-02-03', '10:00', 'Library Seminar Room', 20, '');
UPDATE settings SET value = 'Staff Training' WHERE name = 'site_name';    -- shows on the next page
UPDATE accounts SET failed_logins = 0 WHERE email = 'jo.bloggs@example.org';  -- clears a lock
```

Then set the account's password; it is asked for, never typed on the command line:

```sh
npm run set-password -- jo.bloggs@example.org
```

Until then the account cannot sign in. The seminar date is a real date (`YYYY-MM-DD`): the database refuses anything
else.

## Test it

```sh
npm run typecheck
npm run lint            # includes the project's rules (A31-A37 in the design)
npm test                # unit and integration tests (vitest; needs the compose.dev.yml database, or DB_SERVER_URL)
```

The end-to-end suite runs the same specs against legacy and the new application (`e2e/`, Playwright):

```sh
npx playwright install chromium
npm run build
APP_PORT=3100 APP_PIDFILE=/tmp/seminars.pids ci/start-app.sh   # a fresh database "seminars_e2e" and the app on :3100
NEW_BASE_URL=http://localhost:3100 npm run e2e:new
kill $(cat /tmp/seminars.pids)                                 # stop the app by the id it recorded
```

`npm run e2e:legacy` runs the suite against legacy at `http://localhost:8480` (mail at `:8481`). Start legacy with
`schraj/seminars-legacy-env` (its README); its seeded sign-in is `anna.berg@example.org` / `bergen22`.

`npm run trace` regenerates `docs/trace.md`: each numbered statement and quality requirement against the tests
that carry its number (`[A12]` in a unit or integration test's title, `@A12` in an e2e spec's Playwright tag).

## Continuous integration

`.github/workflows/ci.yml`: backend, frontend and lint on every event; the new-target suite on every pull request (its
tier when the repository variable `E2E_TIERS` is `on`) and on every push to `main`; the whole suite on legacy on
every pull request, every push to `main` and hourly when `main` has moved; and the comparison of the two. Before merging, run `node ci/merge-check.mjs <pull
request number>` by itself and act on its exit status.
