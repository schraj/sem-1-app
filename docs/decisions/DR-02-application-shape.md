# DR-02: Shape of the application: how pages are produced and how forms reach the server

Status: approved by the operator on PR #141 (review of 2026-12-07T06:44:03Z).

Chosen alternative: c, React Router framework mode (directed by the operator in the design review), with document-level forms and links.

## Decision

The application is a React Router framework-mode application (major version 8; spike S4 checked 7.18 and 8.5 with the same results), rendered on the server and hydrated in the browser, hosted in Express (DR-04).

Every form and every link causes a whole-page request (`reloadDocument`), so the browser talks to the server as it does with legacy's pages. A form's response is the result page itself.

Domain logic (the rules for signing in, booking and cancelling, and their data access) lives in server-only domain modules. Route loaders and actions call those modules and render the result, so the same rule serves every page that needs it.

## Summary

- **Chosen:** React Router, as the operator directed (PR #141): a route table with server loaders and actions, server rendering, hydration. Forms and links use `reloadDocument`, so there is no client-side navigation or fetch submission, every page and form outcome but a reload is the same before and after hydration, and inputs after a refusal behave as legacy's (B-18 kept). Domain modules are `.server.ts`, so the build fails if a page tries to pull one into the browser. Spike S4 confirmed it under a CSP with a per-request nonce.
- **Costs:** once the client router has hydrated, reloading a booking or cancel result sends a GET instead of re-sending the form. Reloading a booking confirmation then shows the list, not legacy's "You already have a place", and nothing is booked either way. This is listed as an operator-directed difference. React Router's inline scripts need a per-request nonce. Its `.data` endpoints exist and are covered by the same checks.
- **Rejected:** (a) plain React server rendering with hand-wired hydration would keep the reload behaviour (not tested in spike S1), but the operator asked for React Router; (b) a single-page app with a JSON API changes inputs, reloads and sign-out behaviour.
- **Revisit if** the owner wants the reload behaviour back: React Router can run without client scripts (spike S4, all checks passed), at the cost of no React in the browser (#136).

## Read first in the briefing

§2 Walkthrough A (sign in, list, book, confirmation); §1 "Things in the system".

## Appendix A: the alternatives

Each alternative was written by a separate subagent that saw none of the others. They are reproduced as written; where the record's decision differs from the alternative's text, the decision and Appendix C govern.

### DR-02 alternative a: Server-rendered pages, plain form posts, React as the server-side template engine

#### What it is
- One Node process (TypeScript, Express 5) serves every page at its own address: `GET /` (list), `GET/POST /login`,
  `POST /logout`, `GET/POST /signup?id=…`, `GET/POST /cancel?…`, `GET /health`, and the test-only routes when switched on.
  Each handler loads its data from PostgreSQL, applies the rules, and renders a page component with
  `react-dom/server` `renderToStaticMarkup` into a full HTML document (one shared `Layout`: header user box, footer,
  `<title>` of the form `<page> - <site name>`). No hydration, no client bundle, no `<script>` tag on any page.
- Forms are plain HTML `<form method="post">`. Outcomes follow legacy: sign-in success answers with a 302 to the
  destination; a refused booking re-renders the form with its message; a successful booking or cancel renders the
  confirmation as the response to the POST itself (no redirect), as legacy does.
- React components are `.tsx` files compiled by `tsc` with the server; the browser receives only HTML and one
  stylesheet (the one default styling approach chosen in the appearance decision, served as a static file by
  `express.static`).
- State: the session in PostgreSQL (`express-session` + `connect-pg-simple`), cookie `HttpOnly`, `SameSite=Lax`, no
  expiry, idle limit 24 minutes; everything else in PostgreSQL. Security headers by `helmet` (CSP can be
  `default-src 'self'; script-src 'none'; frame-ancestors 'none'`). Sign-in limit by `express-rate-limit` with a
  PostgreSQL store. Cross-site protection by `SameSite=Lax` plus an `Origin`/`Sec-Fetch-Site` check on every POST
  (or a token from `csrf-csrf` in each form). Mail by `nodemailer`.

#### How it meets the requirements
- Wording, fields, steps and outcomes (first priority): every legacy page maps one-to-one to an address and a
  component, so S-01.01.10, S-02.01.01–06, S-03.01.03/04, S-03.03.01–03 are straight transcriptions of legacy markup.
- Browser-native behaviours legacy users rely on come for free: reload of the confirmation re-submits
  (S-03.01.11 last AC, S-03.03.03 "confirming a second time"), back button, the destination carried in a hidden field
  through failed sign-ins (S-01.01.03), redirect to sign-in from the booking page and the loss of the seminar when a
  session has ended (S-01.03.02, S-01.03.03, S-03.01.13), the e-mail address kept in the field after a failure
  (S-01.01.02), dietary field emptied after a refusal (B-18 kept, unless fixed).
- Works with JavaScript off, like legacy; parity drivers on both sides do the same thing (fill labelled fields,
  press buttons, read text), keeping drivers thin (QR-12 labels/headings found the same way).
- QR-05, QR-07: the handler controls the whole response, so "Database not available…" alone, or a complete error page
  with an error status, is one error middleware. QR-20: CSP is strict and simple because there is no script.
- QR-24: with no `fetch` calls, every state change is a form POST; one middleware guards all of them. Sign-out
  must become a POST form (a button looking like the "Sign out" link) because a GET would be followed cross-site even
  with `SameSite=Lax`: an `approved-change` under the floor/QR-24, listed in `docs/differences.md`.
- QR-16, QR-17, QR-18, QR-21: ordinary server config; links built from the configured site address.
- Strain: the constraint says "React in front". Here React produces the front end's HTML but never runs in the
  browser. If the operator reads the constraint as "a React application in the browser", this alternative fails it.

#### Costs
- Build: lowest. No bundler (no Vite), no client router, no JSON API layer, no client-side state or loading states,
  no API/page duplication of validation. Roughly seven page components and five route handlers.
- Run: one process, one port; no static bundle to build or cache-bust. Each request renders a small page.
- Test: route-level integration tests with `supertest` assert on status and HTML text (fast, no browser); unit tests on
  rules; Playwright only for parity and the few browser checks (QR-23, titles). CI: one `tsc` build, no frontend build
  job, so the "frontend" job is reduced to type-check and component tests; E2E time is dominated by legacy.
- Learn: Express + JSX components without hooks/state is easy to read. Unusual: most React newcomers expect a
  client app and Vite; the README must say plainly that React is used only as a template engine and why.

#### Risks and early signs
- The operator rejects server-only React as not meeting "React in front": shown at the design gate; ask explicitly.
- A future feature wants client interactivity (live places left, inline validation): shown by any new story needing
  it; adding hydration later is possible (same components) but brings in a bundler and a CSP change.
- Hand-written form plumbing (body parsing, re-rendering with entered values, CSRF on every form) drifts per page:
  shown in review if two handlers do it differently; mitigated by one helper for "render form with values and message".
- Libraries for server-only React (no framework) are fewer; `renderToStaticMarkup` is stable and documented.

#### Cost of reversing it later
Moderate. Page components are plain React and can be reused in a client app, but every handler would split into a
JSON endpoint plus client-side fetching, routing and error display; a bundler, a client build job in CI and a looser
CSP would be added; the cross-site protection and the "response to the POST is the confirmation" behaviours would be
redone. Parity specs and drivers would hardly change, because they act only as a user.

### DR-02 alternative b: Single-page application calling a same-origin JSON API

#### What it is
- **Browser:** one React application built with Vite into static files (`index.html`, hashed JS/CSS). React Router (data
  router) maps the legacy addresses to client routes: `/` and `/index.php` (list), `/login.php`, `/logout.php`,
  `/signup.php?id=`, `/cancel.php?id=`. Each route loads its data with a `loader` that calls the API with `fetch`, and
  submits with an `action`. Each route sets `document.title` (`<page> - <site name>`) and renders one `<h1>`.
- **Server:** one Node process (Express) on one origin. It serves the built files (`express.static`, with a fallback
  that returns `index.html` for the page addresses above, including the mail's `//cancel.php`), and a JSON API under
  `/api/…`: `GET /api/session`, `POST /api/session` (sign in), `DELETE /api/session` (sign out),
  `GET /api/seminars`, `GET /api/seminars/:id/booking-page`, `POST /api/seminars/:id/bookings`,
  `GET /api/cancel/:token`, `POST /api/cancel/:token`, `GET /api/settings` (site name, contact), `GET /health`.
- **State:** sessions server-side (`express-session` with a PostgreSQL store), cookie `HttpOnly; SameSite=Lax`. All
  business rules (closing instant, capacity, duplicate, lockout, dietary cut, mail) live on the server; the client only
  displays what the API answers. Request bodies validated with `zod`; types shared from one `shared/` package.
- **Middleware:** `helmet` (CSP `script-src 'self'`, `frame-ancestors 'none'`, nosniff), `express-rate-limit` on
  `POST /api/session`, an Origin check plus JSON-only bodies on every state-changing API call, `nodemailer` for mail.

#### How it meets the requirements
- **Serves well:** QR-20 (a Vite build has no inline script, so a strict CSP is easy); QR-24 (JSON bodies cannot be sent
  by a plain cross-site form; SameSite cookie + Origin check); QR-14, QR-16, QR-17, QR-21 are ordinary API middleware and
  routes; QR-23 (all assets are one hashed bundle from the same server); S-02.01.*, S-03.01.03..11, S-03.03.01..05 map
  one route to one API call; QR-09/QR-10 sit in the booking endpoint's transaction regardless of the page technology.
- **Strains, each needing deliberate work to stay as legacy:**
  - S-03.01.11 / S-03.01.08 "reloading the confirmation re-submits": an SPA reload re-renders the empty form, it does
    not re-post. Either emulate (keep the outcome only in memory so reload shows the form again) or list a difference.
  - S-01.03.03 / S-03.01.13 / B-07 (kept, low): the client knows the seminar, so landing on the list after a lost session
    must be coded on purpose (the 401 handler drops the destination for a submit but keeps it for a page open).
  - S-01.01.02 / S-01.01.10: the email field after a failure must show the server's trimmed, lower-cased value, not
    what was typed; the password field must be cleared; no client-side validation (`noValidate`).
  - S-01.01.03 / S-01.01.11: destination kept in the address; open-redirect fix (B-01) is a client check plus a server
    check; the cookie `next` and line-break cases have no SPA equivalent (differences to list).
  - S-03.01.02 / S-03.03.06: leading-digit parsing and "form value wins over address" are rules the API must apply to
    path/query/body explicitly; the `id` cookie precedence is a PHP artefact (difference to list, decided with Q-13).
  - S-04.03.01 / QR-05: legacy shows only "Database not available. Please try again later." with no layout. The shell
    loads from static files even when the database is down, so the SPA must replace the whole page (no header/footer)
    when an API call answers 503: one top-level error boundary.
  - QR-07 / S-04.03.02: error boundary renders a complete "could not be completed" page; status lives on the API call.
  - S-04.03.03 titles, S-04.03.07 / QR-12: titles and headings set per route; route changes are not announced to
    screen readers (legacy has full page loads); focus on the `<h1>` after navigation to keep parity of experience.
  - S-04.03.04: `no-store` on the API and on `index.html`; hashed assets cacheable (matches "stylesheet is cacheable").
  - S-04.01.01/02 settings read per request: the shell fetches `/api/settings` on each full load and each navigation.
- **Neutral:** Q-13 (token vs sign-in) fits either way; QR-01, QR-02, QR-11, QR-22 are server rules.

#### Costs
- **Build:** two build targets (Vite client, `tsc` server), a dev proxy from Vite to the API, a route + loader + action +
  API handler + zod schema per page (about 5 pages, ~10 endpoints). Hand-written emulation of the strains above.
- **Run:** one Node process, static files served by it; no SSR runtime. Small.
- **Test:** API handlers tested with `supertest` (fast, most rules); components with Vitest + Testing Library; parity
  E2E unchanged in shape (drivers read rendered pages; Playwright waits for loaded content). CI builds the client once
  (~30 s) before E2E. Parity specs need care to wait for data, not for `load` events.
- **Learn:** React Router data APIs, the API contract, the session/CSRF set-up. Two places to look per feature (route and
  handler), joined by shared types. Conventional for a React + Node newcomer.

#### Risks and early signals
- **Silent divergence from legacy navigation** (reload, back button, lost session, error page without layout): shows up
  as parity failures on S-03.01.08, S-03.01.13, S-04.03.01 in the first booking and failure specs; write those first.
- **Flaky parity from asynchronous rendering** (spec reads before the loader finishes): shows as tests that fail then
  pass; the lint's no-retry rule exposes it. Mitigate with a "page ready" convention (render nothing until loaded).
- **Rules creeping into the client** (closing time computed in the browser, wrong zone, QR-01): watch review for date
  logic under `client/`; a lint rule can forbid importing the date-rule module there.
- **Router normalising `//cancel.php`** or query parsing differing from PHP: one smoke spec on the mailed link.
- **Pages unusable without JavaScript** (legacy works without it): not required by any story; record as a difference
  if the operator cares.

#### Cost of reversing it later
Moderate. The API handlers and the domain/service layer survive any move to server rendering (they become the
form handlers' back end). What is lost: every route component's loader/action wiring, the client error boundary and the
emulations of legacy navigation (rewritten as server form posts and redirects), the dev proxy and the client build.
Parity specs and drivers are unaffected, because they speak only to pages and mails.

### DR-02 alternative c: Server-rendering React framework (React Router v7 framework mode), progressive enhancement over HTML forms

#### What it is
- One Node process: **React Router v7 in framework mode** (`react-router`, `@react-router/node`, `@react-router/express`,
  built with Vite) mounted in a small **Express** server. Express carries what is not a page: security headers
  (`helmet`), the per-address sign-in limit (`express-rate-limit`, QR-14), the Origin/`Sec-Fetch-Site` check on every
  POST (QR-24), request logging (`pino-http`), `/health` (QR-21) and the test-only routes behind a setting (QR-16).
- Each page is one route module (`app/routes/*.tsx`) with a `loader` (reads for GET), an `action` (handles the POST of
  that page's form) and a component. Routes: list `/`, sign-in `/login`, sign-out (POST action), booking
  `/seminars/:id`, cancel `/cancel/:token-or-id`. Domain rules live in plain server modules (`app/server/*.server.ts`:
  booking rules, closing time, lockout, mail) that loaders and actions call; route modules hold no business rule.
- Pages are rendered to full HTML on the server. Forms are `<Form method="post">`, which renders a real `<form>`: with
  JavaScript off it is a normal form post answered by a redirect or a re-rendered page; with JavaScript on the same
  action runs via fetch and the page updates without a full reload. The decision can also ship with client scripts
  omitted entirely (no `<Scripts/>`), which leaves pure server-rendered HTML; default is hydrated.
- Sessions: `createSessionStorage` backed by a PostgreSQL `sessions` table (server-side, so sign-out and idle expiry
  are exact and an ended session cannot be revived, S-01.02.01, QR-11); cookie `HttpOnly`, `SameSite=Lax`, no expiry.
- Data in PostgreSQL only (access library is a separate decision); mail sent from the booking action via the mail
  module (Nodemailer is the conventional choice, separate decision).

#### How it meets the requirements
- **Wording, fields, steps, outcomes** (E-01..E-03): server-rendered HTML lets each page reproduce legacy's text and
  form fields exactly; a refusal re-renders the same page with the message and keeps the email field filled
  (S-01.01.02) via `useActionData`; "already have a place"/"full"/"closed" (S-03.01.05, .08, .09) are action results.
- **Destination after sign-in** (S-01.01.03, S-01.03.02): loader of the booking page `redirect`s to `/login?next=…`;
  the sign-in action redirects there. S-01.03.03 / S-03.01.13 (expired session on submit lands on the list) is
  reproduced by the booking action redirecting to `/login` without `next`. Whether B-01 (open redirect) is fixed is
  for another decision; the action is the single place to apply it.
- **Page titles and one heading** (QR-12, S-04.03.03): each route's `meta` export gives `<page> - <site name>`.
- **Failures**: QR-07 via the root `ErrorBoundary` (status 500, complete page). QR-05 (only "Database not available…")
  needs a dedicated path: the loader/action throws a typed error that the root boundary renders as that text alone,
  or Express answers before React when the pool reports the database down. QR-06: action catches mail failure, logs it.
- **Concurrency** (QR-09, QR-10): the action runs one transaction; the framework adds no constraint either way.
- **Floor**: QR-20 CSP works with framework mode if a per-request nonce is passed to `<Scripts nonce>` /
  `<ServerRouter nonce>`; QR-17 links built from a configured base URL in the mail module; QR-23 static assets are
  hashed files served by Express from the build.
- **Parity**: drivers drive the same pages by label (QR-12); with hydration on, Playwright must wait for navigation
  after a submit; legacy URLs (`/login.php`, `?id=`) differ, which the drivers express per application.
- Strains: S-01.01.11 and S-03.03.06 describe PHP-specific input quirks (cookie `next`, `id` cookie precedence,
  leading digits) that a framework does not reproduce by default; each kept quirk is explicit code in a loader/action.

#### Costs
- **Build:** small. One package, one build (`react-router build`), no separate API, no client state library, no
  hand-written fetch layer; about five route modules plus server modules. Express glue ~100 lines.
- **Run:** one Node process plus PostgreSQL and the relay; server memory modest; no CDN or second service.
- **Test:** unit tests (Vitest) on server modules; integration tests call the Express app with `supertest` (real
  HTTP, every route, headers, Origin refusal) against a test PostgreSQL; E2E/parity with Playwright against the built
  server. CI: one Vite build (~30-60 s), one server start per shard; no extra job for a separate frontend/backend.
- **Learn:** a newcomer must learn the loader/action/`Form` model, `routes.ts`, `.server.ts` boundaries and the
  framework's single-fetch data path. Well documented; smaller surface than a SPA + API, but framework-specific.

#### Risks (and what shows them early)
- **CSP with hydration**: framework inlines a hydration script; without the nonce wiring the page breaks under a strict
  CSP. Early sign: the scaffold's `@smoke` spec with the CSP header on and a console-error check.
- **Hydration mismatch on dates** (QR-01): formatting dates in the browser zone differs from London. Mitigation:
  loaders return dates already formatted as strings in the site zone. Early sign: unit test at a UTC/London boundary
  plus a hydration-warning check in E2E.
- **Client navigation hides HTTP behaviour**: with JS on, a POST goes to `/<route>.data` and redirects are handled in
  the browser; QR-24 and QR-07 must be tested on both the HTML post and the data request. Early sign: integration
  test of a foreign-Origin POST to both endpoints in the scaffold.
- **Framework churn** (Remix merged into React Router v7; major versions move conventions). Early sign: deprecation
  warnings at upgrade; pin the major version.
- **Error shaping**: QR-05 "message and nothing else" fights the root layout; early sign: integration test with the
  database stopped in the first work item.

#### Cost of reversing it later
- Moderate. Domain rules, mail, sessions table and SQL sit in plain server modules and survive any move. What would
  change: every route module (loader/action/component, about five) would be split into an API endpoint plus a
  component (to go SPA + API), or into templates and handlers (to go to plain server pages); the Vite/React Router
  build and the hydration/CSP wiring would be replaced. Playwright specs and drivers are unaffected as long as pages,
  labels and wording stay the same; integration tests written against HTTP mostly survive.
- Variant note: Next.js (App Router, server actions) fits the same shape, but its caching model and nonce-based CSP
  (which forces dynamic rendering) add concepts this five-page application does not need; React Router is the
  concrete pick here.

## Appendix B: the attack

Written by a subagent that wrote none of the alternatives; it names the requirements it tested each against.

### DR-02 attack: shape of the application (pages and form submission)

Read: brief, DR-02-a/b/c, `requirements/requirements.md`, `docs/quality-requirements.md`, `docs/domain-briefing.md`
(app repo `main`). Legacy source not opened. Severity: fatal / serious / minor.

#### Common to all three (not counted against one)
- QR-08 (no cancel token in the log): every alternative carries the token in the request path or query
  (`/cancel?…`, `/api/cancel/:token`, `/cancel/:token`), and a per-request log line (`pino-http` or similar) writes the
  URL by default. Each needs a redaction rule; none counts it. minor.
- S-01.01.08 AC4 (fresh session on sign-in): needs explicit session regeneration in every shape; none says so. minor.
- S-03.01.12 AC1 (one session's submissions handled one after another): PHP's session lock serializes; Node does not.
  The visible outcome holds only through QR-09's transaction; concurrent writes to the same session record can still
  overwrite each other (e.g. sign-in racing another request). minor.

#### Alternative a: server-rendered pages, React only as a template engine on the server
1. **Constraint "TypeScript at both ends, React in front"** (brief, fixed): the browser receives no script, so no
   TypeScript and no React run in front; React is used only on the server. The alternative admits this. If the
   operator reads the constraint as "React in the browser", it cannot be met without a rewrite to another shape.
   **fatal if read that way, otherwise serious**, and it can only be settled at the design gate. The CI brief also
   assumes a frontend job (CI cost rule 4); here that job is a type-check only. minor.
2. **Economy (conventional choice)**: `renderToStaticMarkup` with Express and no framework is not the conventional
   React setup. The "render form with values and message" helper, the per-form CSRF wiring and the layout are
   hand-written plumbing the alternative counts only as a review risk. serious (newcomer cost), not fatal.
3. **QR-24 / S-01.02.01 / S-01.03.01 (sign-out link)**: the claim that sign-out *must* become a POST form is too strong.
   A cross-site top-level GET does carry a `Lax` cookie, but a `Sec-Fetch-Site`/`Origin` check on `GET /logout` would
   refuse it and keep the link. Turning the link into a button is a change the user can see, and the drivers would
   find it by a different role on each application. The alternative also classes it as an `approved-change` "under the
   floor". QR-24 is of kind **fix**, not floor, so it is a `legacy-bug` that needs a legacy pin spec. Misclassified. minor.
4. **S-01.03.03 / S-03.01.13 / B-07 (seminar lost after the session ends)**: claimed to "come for free". It does so only
   if the booking form posts to an address *without* `?id=` (legacy posts the id in the body). The route list given,
   `GET/POST /signup?id=…`, suggests the action keeps the id, and the redirect would then keep the seminar, which
   silently fixes B-07 (a low-severity bug that blocks nothing, so the defects rule says keep it). minor, but the
   claim is wrong as written.
5. **S-01.01.11 / S-03.01.02 / S-03.03.06 (cookie `next`, cookie `id`, reading leading digits)**: these are PHP request
   quirks, not "straight transcriptions". Each kept quirk is explicit code; none is counted. minor.
6. **QR-11 (24-minute idle limit, cookie without expiry)**: with no `maxAge`, `connect-pg-simple` falls back to its own
   `ttl` (1 day by default), so `ttl: 1440` and touch-on-request must be set explicitly. This is achievable but not
   mentioned. minor.
7. Claims checked and found correct: a reload of the POST confirmation re-submits as in legacy (S-03.01.11 AC4,
   S-03.01.08 AC4, S-03.03.03 AC3); the dietary field empties after a refusal (S-03.01.07, B-18 kept);
   `script-src 'none'` meets QR-20; QR-05 can return the text alone; QR-07 can return a real status.
   `express-rate-limit` has PostgreSQL stores only from third parties (e.g. `@acpr/rate-limit-postgresql`), not an
   official one. minor.

#### Alternative b: single-page application calling a JSON API
1. **S-03.01.11 AC4 / S-03.01.08 AC4 (reloading the confirmation re-submits and gives "You already have a place")**:
   an SPA reload runs the loader again and shows the open form. The proposed "emulation" (keep the outcome in memory
   so a reload shows the form) does not reproduce legacy: it reproduces the difference. That difference is none of
   the allowed kinds, so it is a **regression** to list. Matching legacy would mean replaying the POST on reload from
   `sessionStorage`, a hack the alternative did not count. **serious**: a parity spec on S-03.01.08 fails as
   designed.
2. **QR-24 / S-01.02.01 (sign-out from another site)**: `/logout.php` is kept as a *client route* whose loader calls
   `DELETE /api/session`. A cross-site top-level navigation to `/logout.php` loads the SPA, which then sends a
   same-origin DELETE that passes the Origin check, and the member is signed out. QR-24 fails unless sign-out is never
   performed by a route load. **serious** (an easy fix, but the design as written breaks the requirement).
3. **QR-07 ("answers with an error status and a complete page")**: the document is the static `index.html` with 200.
   Only the API call carries the error status ("status lives on the API call"). Read as written, QR-07 is met only
   if its test is redefined to the API call. serious.
4. **QR-05 / S-04.03.01 ("only the text, nothing else")**: the shell's `<title>`, stylesheet and root markup still load
   from static files, so the response is never "only the text". The error boundary can hide everything visible, but
   the title remains. minor to serious, depending on how the parity spec reads the page.
5. **S-01.01.10 / S-01.01.02 (password not kept, e-mail shown trimmed and lower-cased) and S-03.01.07 AC4 / B-18
   (dietary note discarded after a refusal)**: after a fetch submission, inputs keep the DOM values the user typed.
   Matching legacy needs a deliberate reset (`key`/controlled inputs) on each form. Without one, B-18 gets fixed by
   accident, which is a difference of no allowed kind. The alternative names the e-mail case only. serious.
6. **S-04.03.03 / QR-12 (titles)**: `document.title` depends on `/api/settings` (site name), so the title is wrong
   until two fetches resolve. A parity title check can read it too early. The suite's no-retry rule turns this into a
   flake. minor.
7. **S-03.03.06 AC4 / S-03.02.03 (`//cancel.php`)**: an in-app navigation to a path starting with `//` is a
   protocol-relative URL (`pushState` throws or leaves the site). It works on first load only. Flagged by the
   alternative, but the cause is misstated as router normalising. minor.
8. **Economy**: a JSON API, `zod` schemas, a shared types package, a dev proxy, loaders and actions, plus emulations of
   full-page behaviour, all to show five server-decided pages. These are more parts than any story asks for, and
   legacy works without JavaScript. serious against the economy constraint, not fatal.

#### Alternative c: React Router v7 framework mode, hydrated by default
1. **S-03.01.11 AC4 / S-03.01.08 AC4 (reload re-submits)**: with hydration on (the stated default), `<Form>` submits by
   fetch to `/<route>.data`, so no POST history entry exists, and a reload GETs the booking page and shows the form.
   This is the same regression as an SPA, and the alternative does not mention it. **serious**. It is avoided only
   with `<Scripts/>` omitted, and then the "React in front" strain of a pure server render returns.
2. **Hydration race, which makes parity non-deterministic**: Playwright can click "Sign up" or "Sign in" before
   hydration finishes. That submission is a native document POST (progressive enhancement); a later one goes by
   fetch. The two paths differ in reload behaviour, in what the inputs keep, and in status handling. So the same spec
   can pass or fail by timing. The no-retry rule reports it as flaky. **serious**, and not counted.
3. **S-01.01.02 / S-01.01.10 / S-03.01.07 AC4 / B-18 (inputs after a refusal)**: on the fetch path, uncontrolled inputs
   keep what was typed. The password stays filled, the e-mail is not shown trimmed and lower-cased, and the dietary
   note survives, which fixes B-18 silently. "Via `useActionData`" does not reset a `defaultValue` that is already
   mounted. serious.
4. **QR-05 / S-04.03.01 on client navigation**: the alternative's remedy (Express answers first when the database is
   down) covers document requests only. A failing `.data` request renders the root `ErrorBoundary` inside `Layout`
   (header and footer stay), unless a full reload is forced. serious.
5. **QR-11 (sessions)**: `createSessionStorage` is a hand-written CRUD adapter. With a cookie that has no expiry, no
   `expires` is passed, so the 24-minute idle limit and the touch on every request (`commitSession` on each
   response) are hand-coded. Express is also present, so sessions, rate limiting and test-only routes are split
   between two request models: the same problem solved twice. serious.
6. **QR-20**: claims checked. The framework does inline its context and hydration script, and the nonce must go to
   `<Scripts>`, `<ServerRouter>` and the stream renderer, on every route. Correct as stated, and the scaffold smoke
   check is a sound early sign.
7. **S-03.01.02 AC4 / S-03.03.06 (form value wins over the address; `id` cookie)**: `/seminars/:id` puts the id in the
   path. Keeping "form value wins" needs explicit code in each action. minor.
8. **S-04.03.07 / QR-12**: client navigations change neither focus nor announcement, unlike legacy's full page
   loads. minor.

#### Worst finding per alternative
- a: React never runs in the browser; fatal if the operator reads "React in front" as a client application.
- b: a reload of the booking confirmation cannot re-submit (S-03.01.08 AC4, S-03.01.11 AC4), so a regression of no
  allowed kind (serious), alongside cross-site sign-out through the `/logout.php` client route (QR-24, serious).
- c: hydration makes the same submission take two paths by timing, so parity is non-deterministic and the reload
  behaviour (S-03.01.08 AC4) is lost on the fetch path (serious).

## Appendix C: how the attack's findings on the chosen alternative are handled

- **"React in front" (a, fatal if read strictly): adopted by amendment.** The pages are hydrated in the browser, so React
  and TypeScript run in front. Forms stay native, so hydration changes no behaviour. Question item
  "React in front means server-rendered React hydrated in the browser" records the assumption.
- **Economy and hand-written plumbing: partly adopted.** One `render(res, Page, props, status)` helper and one form helper
  are the only plumbing. Their behaviour is held by integration tests, and the design states why no framework is used
  (c's attack).
- **Sign-out as a POST: rejected.** Sign-out stays a plain link, as in legacy. After the consistency review, cross-site sign-out is not treated as a defect the rule allows fixing (it loses, corrupts or exposes nothing; DR-11).
- **B-07 claim (seminar lost after the session ends): adopted.** As in legacy, the booking form posts to an address
  without `?id=`. The id travels in the body, so the redirect to sign-in loses the seminar as legacy does (S-01.03.03,
  S-03.01.13).
- **Kept quirks (cookie `next`, cookie `id`, leading digits): adopted.** Each is explicit code with its own spec, listed
  in the design's interfaces section.
- **QR-11 store `ttl`: adopted.** The store's ttl is 1 440 s, and every page request touches the session.
- **Spike S1 (after the attack): confirmed.** Whole-document server render and hydration under a strict CSP, with native forms
  untouched, works (spike `spike/ssr-hydrate`). Pages use `renderToString` (no streaming), and the E2E console check
  records React's recoverable errors.
- **Operator's design review (PR #141): decision changed from (a, amended) to (c), React Router.** The operator commented: "Let's use react router. Still, domain logic should be separated from page logic so domain logic can be reused across pages." The findings of the attack on (c) are answered as follows:
  - **Hydration race:** every form and link uses `reloadDocument`, so a submission is a document POST whether or not hydration has finished (spike S4: no `.data` request is made).
  - **Reload behaviour lost:** confirmed by spike S4. Once the client router hydrates, a reload sends a GET. This is listed as an operator-directed difference, with the no-scripts option named in the record.
  - **Inputs keep typed values:** not on document posts; the response is a fresh page.
  - **QR-05 on client navigation:** there is no client navigation. Database failures are answered in one place, before rendering.
  - **Second request model beside Express:** Express does cross-cutting work only, and sessions go through one API in the load context (DR-04).
  - **Nonce plumbing:** spike S4 found the five inline scripts and confirmed the nonce covers all of them.
  - **Domain separation:** domain logic lives in `.server.ts` modules; loaders and actions call them; pages only render.

## Change log

- Created in the design pull request.
- Design review round 1 (operator, PR #141, before approval): the operator directed React Router ("Let's use react router. Still, domain logic should be separated from page logic so domain logic can be reused across pages."); chosen alternative changed from a to c, with document-level forms and links and server-only domain modules; spike S4 added; Appendix C note added.
- After approval: status line updated to record the operator's approval.
- After approval: the owner approved the reload difference (a reload of a form's result sends a GET) as an `approved-change` on #197 (https://github.com/schraj/sem-1-app/issues/197#issuecomment-7489817736; D-17 in `docs/differences.md`). The decision and summary are unchanged; the appendix's attack calls it a regression, as it was classed then. Entry 13 of `docs/design-changes.md`.
