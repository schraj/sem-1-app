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
npm run migrate
npm run dev                               # http://localhost:3000/sign-in
```

For a live install, start from `.env.example` instead: every variable is described in `docs/system-design.md`
section 6.3. The application refuses to start when a required value is missing or unsafe.

`npm run build` then `npm start` runs the production build.

## Test it

```sh
npm run typecheck
npm run lint            # includes the project's rules (A31-A37 in the design)
npm test                # unit and integration tests (vitest)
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

## Continuous integration

`.github/workflows/ci.yml`: backend, frontend and lint on every event; the new-target suite on every pull request (its
tier when the repository variable `E2E_TIERS` is `on`) and on every push to `main`; the whole suite on legacy on
every pull request, every push to `main` and hourly when `main` has moved; and the comparison of the two. Before merging, run `node ci/merge-check.mjs <pull
request number>` by itself and act on its exit status.
