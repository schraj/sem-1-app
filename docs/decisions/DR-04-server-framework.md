# DR-04: Server framework

Status: approved by the operator on PR #141 (review of 2026-12-07T06:44:03Z).

Chosen alternative: c.

## Decision

The server is Express 5, hosting the React Router application through its Express adapter. Express middleware runs before React Router and does the work that is the same for every request:
- security headers with the per-request nonce;
- redirecting paths with repeated slashes;
- the request log;
- the cross-site check of form submissions, before React Router's own origin check;
- `express-session`;
- static files, health and the test-only routes.

## Summary

- **Chosen:** Express 5 stays, as the host React Router's own Express adapter is made for (the operator asked whether it changes: it does not; its role narrows). Loaders and actions reach the session through a small session API in the load context (a typed context key in React Router 8) (sign in, sign out, current account), so there is one session mechanism.
- **Costs:** middleware order is behaviour, so a test covers every route. Paths with repeated slashes (legacy's double slash in a mailed link) are redirected, not rewritten, because a rewrite breaks hydration (spike S4). Express must not parse form bodies before React Router. Links are never built from the request's address, which React Router derives from `Host`. A cross-site refusal is a plain-text 403, as React Router's own origin check answers in plain text before any page code (spike S4).
- **Rejected:** (a) no framework hand-writes what Express does; (b) Fastify's pairing with `connect-pg-simple` is undocumented and React Router's adapter is for Express; (d) NestJS adds dependency injection no requirement needs.
- **Revisit if** React Router's own middleware takes over sessions and headers in a later major.

## Read first in the briefing

§2 Walkthrough A (every page in order).

## Appendix A: the alternatives

Each alternative was written by a separate subagent that saw none of the others. They are reproduced as written; where the record's decision differs from the alternative's text, the decision and Appendix C govern.

### DR-04 alternative a: As legacy, no framework (Node's `http` module, one handler per page)

#### What it is
- One Node process (TypeScript, compiled with `tsc`) calls `http.createServer` from `node:http`. A hand-written route
  table (an object keyed by method and path, about 30 lines) maps each address to one handler module, the way legacy has
  one `.php` file per page: sign-in, sign-out, list, booking, cancel, plus health, static files and the test-only routes
  (the latter registered only when the switch is on, QR-16). Unknown paths answer 404 from the same table.
- Each handler is an `async (req, res, ctx)` function. `ctx` is built once per request by a small shared module:
  parsed URL (`new URL`, `URLSearchParams`), form body (read the stream with a size cap, parse
  `application/x-www-form-urlencoded` with `URLSearchParams`), cookies (`cookie` package), the session (DR-05), the
  settings and the database pool (DR-03). Pages are produced as DR-02 decides (e.g. React `renderToString`, or built
  React files served beside a JSON API); this alternative does not change that.
- Cross-cutting work is one wrapper around every handler, in this order: request log line (`pino`, QR-08), security
  headers (`helmet` is Connect-style `(req, res, next)` and runs on raw `http` unchanged, QR-20), the cross-site check
  on state-changing requests (Origin/`Sec-Fetch-Site`, a few lines, QR-24), the per-client limiter
  (`rate-limiter-flexible`, framework-agnostic, QR-14), then the handler inside `try/catch` that turns any thrown error
  into an error status and a complete "could not be completed" page (QR-07) or the database-unavailable page (QR-05).
- Static files (stylesheet, built assets) through `sirv` or `serve-static`, both usable on raw `http` (QR-23).
- Nothing is stored by the server layer itself; data lives in PostgreSQL as the other decisions say.

#### How it meets the requirements
- Fidelity to legacy addresses and quirks is easiest here, because nothing normalises the request before the handler
  sees it: `//cancel.php` reaches the cancel handler as written (S-03.03.06, B-15, if DR-11 keeps legacy paths),
  leading-digit ids, a repeated parameter (`getAll`) and cookie-over-query precedence (S-03.01.02, S-03.03.06,
  S-01.01.11) are plain code in the handler, wherever the defects rule keeps them.
- S-04.03.04 (HTML, UTF-8, `no-store` on pages, cacheable stylesheet) and S-04.03.10 (404 for non-pages, internal files
  not served, B-21) are explicit lines in the wrapper and the route table.
- QR-05, QR-07, QR-08, QR-14, QR-16, QR-17 (site address from configuration only; `req.headers.host` is never read),
  QR-20, QR-21, QR-24 are each one place in the wrapper or one handler; nothing is implicit.
- Strains: the economy rule "do not hand-write what a maintained library does" and "use the conventional choice". The
  router, body reading with a size limit (QR-02 needs only 200 characters, but an unbounded body must be refused),
  redirects, `HEAD` handling and error wrapping are hand-written. Node itself rejects a redirect target containing a
  line break (it throws on invalid header characters); B-02's empty page must become a handled outcome on purpose.

#### Costs
- Build: about 250-400 lines of plumbing (router, context, body reader, wrapper, redirect/response helpers) before the
  first page, each needing unit tests. The pages themselves cost the same as under any framework.
- Run: the smallest footprint; no framework dependency to update. Startup is instant.
- Test: integration tests start the server on an ephemeral port and use `fetch`, or call the request listener through
  `light-my-request` (framework-agnostic). CI time is no different from a framework; there is more plumbing to test.
- Learn: Node's `http` API is widely known, but the routing and context conventions are this project's own and must be
  written down (`docs/conventions.md`); a newcomer cannot look them up in a framework's documentation, and a new route
  must be added to the wrapper's protections by following that convention, not by a framework default.

#### Risks and what would show each early
- A response path that skips the wrapper (404, error, static, health) misses a security header or the log line. Shown
  early by the QR-20 integration test run over every route, including an unknown address and a forced error.
- An async handler's rejected promise escapes and crashes the process instead of giving the QR-07 page. Shown by the
  QR-07 test that forces an error, plus a lint rule against floating promises (`@typescript-eslint/no-floating-promises`).
- Home-grown body or cookie parsing mis-handles an edge (charset, duplicated keys, oversize body, malformed encoding).
  Shown by unit tests of the context builder with malformed input, and by the parity specs on the booking and cancel
  forms.
- Plumbing grows into a private framework as needs appear. Shown by the part review's economy check (9.6): if the
  plumbing passes ~400 lines or gains plugins, the choice should be revisited.

#### Cost of reversing it later
Medium-low, if handlers are kept thin (read `ctx`, call a service function, render, answer) and the services, queries
and page components never touch `req`/`res`. Moving to a framework then means rewriting the route table, the context
builder and the wrapper (replaced by the framework's hooks and plugins) and re-registering each handler; the services,
SQL, pages and all tests through HTTP stay. If handlers mix business rules with raw `req`/`res` handling, every route
must be rewritten.

### DR-04 alternative b: Fastify with its own plugins

**What it is.** The Node server is one Fastify 5 application in TypeScript, built from Fastify's maintained plugins:
- `@fastify/static` serves the built React bundle and its stylesheet (and nothing else from disk); the server answers
  the application's routes (pages/API, whichever the rendering decision chooses) from one process.
- `@fastify/formbody` parses posted forms (if forms post natively); JSON bodies are built in. Every route declares a
  JSON schema for its input (Fastify's built-in Ajv validation, with `@fastify/type-provider-typebox` so the schema is
  also the TypeScript type).
- `@fastify/cookie` + `@fastify/session` for the sign-in, with the session rows kept in PostgreSQL through an
  express-session-compatible store (`connect-pg-simple`), so a session ended on sign-out or idle cannot come back.
  `request.session.regenerate()` on every successful sign-in; cookie `HttpOnly`, `SameSite=Lax`, no `Expires`.
- `@fastify/helmet` sets CSP, `X-Frame-Options`/`frame-ancestors`, `nosniff` on every response (`onRequest` hook).
- `@fastify/rate-limit`, registered on the sign-in route only, keyed by client address (`trustProxy` set from config),
  in-memory store (one process; nothing is deployed).
- `@fastify/csrf-protection` (or an `Origin`/`Sec-Fetch-Site` check in one `preHandler` hook) on every state-changing
  route.
- Logging is Fastify's built-in pino: one line per request and per error to stdout, with `redact` paths for password,
  cookie, session id, cancel token and dietary note.
- One `setErrorHandler` and one `setNotFoundHandler` for every route; a database-unreachable error maps to the exact
  legacy text. Configuration is read and checked once at start-up (`@fastify/env` or a small schema), and the app
  refuses to start without the session secret, database URL and site address.
- Tests drive the app in-process with `fastify.inject()` (no port, no browser) for integration tests; Playwright
  drives the started server for E2E/parity. PostgreSQL and the mail catcher run in Docker locally and as CI services.

**How it meets the requirements.**
- Sign-in, lock, destination, sign-out (S-01.01.01–11, S-01.02.01, S-01.03.01–04): plain route handlers; sessions
  regenerated on sign-in (S-01.01.08); a server-side store makes sign-out final (S-01.02.01) and gives the 24-minute
  idle limit exactly (QR-11, Q-06) via the store TTL refreshed per request.
- Booking, mail, cancel (S-03.01.x, S-03.02.x, S-03.03.x): handlers call domain functions; atomicity (QR-09, QR-10)
  lives in SQL, not in the framework. Mail failure is caught and logged (QR-06, QR-08).
- Floor: QR-14 (rate-limit plugin), QR-16 (test-only routes registered only when a setting is on, so they are 404
  otherwise), QR-17 (site address from config; `request.hostname` never used to build links), QR-18 (start-up config
  check), QR-20 (helmet), QR-21 (a `/health` route that pings PostgreSQL and calls the mail transport's verify),
  QR-23 (static plugin, hashed asset names), QR-24 (csrf plugin / origin hook, SameSite cookie).
- Failure behaviour: QR-05 (error handler maps connection errors to the legacy text), QR-07 (error status + full page).
- Response basics S-04.03.04 (no-store on pages, cacheable stylesheet) via one `onSend` hook; S-04.03.10 (unknown
  address gives 404) via the not-found handler.
- Strains: legacy's oddities that a framework normally prevents must be reproduced on purpose where kept, e.g.
  S-01.01.11 (unchecked destination, cookie `next`, B-01/B-02) — Fastify's `reply.redirect` rejects some of these and
  the defects rule may fix them anyway; to be settled with B-01.

**Costs.**
- Build: about the same lines as any framework; each floor item is a registered plugin plus configuration, not
  hand-written code. TypeBox schemas add a little typing work per route but remove hand-written input checks.
- Run: one Node process; Fastify's overhead is negligible at this size. Sessions add one PostgreSQL table.
- Test/CI: `inject()` integration tests run in milliseconds without a listening port, so the backend job stays short;
  E2E time is set by Playwright, not by the framework.
- Learn: Fastify's plugin/encapsulation model (`register`, decorators, hooks order: onRequest → preHandler → handler
  → onSend) is a step beyond Express for a newcomer; the documentation is good and the app uses perhaps six hooks.
  Fewer tutorials and Stack Overflow answers than Express.

**Risks, and what shows them early.**
- `@fastify/session` and the idle limit: whether the PG store's TTL is refreshed on each request (rolling) with a
  cookie that has no expiry. Shown by the QR-11 integration test with the clock moved; fallback is a `lastSeen` value
  in the session checked in one hook. Worth a short spike (half a day).
- Plugin encapsulation surprises (a hook registered in a child context not applying to all routes, e.g. helmet or the
  CSRF check missing on one route). Shown by the QR-20/QR-24 tests that iterate over every registered route
  (`fastify.printRoutes()` / `onRoute` collection).
- Rate-limit keyed on the wrong address behind a proxy (all clients share one key). Shown by the QR-14 test with two
  addresses; `trustProxy` is explicit configuration.
- Major-version churn of Fastify and its plugins (v4 → v5 needed plugin upgrades together). Shown by Dependabot/
  `npm outdated` in CI; plugins are versioned with the core.

**Cost of reversing it later.** Moderate and local to the server's outer layer: route registration, hooks, the
error/not-found handlers, the session/cookie/helmet/rate-limit/csrf configuration and the `inject()`-based integration
tests would be rewritten for another framework. Domain rules, SQL, mail, React and the Playwright parity suite are
untouched if handlers stay thin (a design statement can require that). The session table may need a different store
format. Estimated a few days for this application.

### DR-04 alternative c: Express 5 with middleware

#### What it is
- One Node process runs **Express 5** (`express@5`, `@types/express@5`). It serves the built React bundle and its
  assets with `express.static` and answers the application's HTTP routes (sign-in, sign-out, list, booking, cancel,
  health). Express 5 passes a rejected promise from an `async` handler to the error middleware, so no wrapper library
  is needed.
- Each cross-cutting concern is one maintained middleware, mounted once in a fixed order in one file (`app.ts`):
  1. `helmet`: CSP, `frame-ancestors 'none'`/`X-Frame-Options: DENY`, `nosniff`; `x-powered-by` off (QR-20, B-20).
  2. `pino-http` (with `pino`): one line per request and per error to stdout, with `redact` paths for the password,
     cookie and session id, the cancel token and the dietary note (QR-08).
  3. `express-session` with `connect-pg-simple`: the session lives in a PostgreSQL table; the cookie has no `maxAge`
     (ends when the browser closes), `httpOnly`, `sameSite: 'lax'`, `rolling: true`; store TTL 24 minutes, so
     the idle limit is enforced on the server and is exact (QR-11, S-01.03.04). Session regenerated at sign-in.
  4. A same-origin check on every state-changing request (refuse unless `Origin`/`Sec-Fetch-Site` is same-origin),
     plus the `SameSite` cookie (QR-24, B-06, B-16). If a token is wanted as well, `csrf-csrf` (double submit).
  5. `express-rate-limit` on the sign-in route only, keyed by client address (`trust proxy` set from configuration,
     off by default), beside legacy's per-account lock kept in the accounts table (QR-14, S-01.01.04..06).
  6. Body parsing (`express.urlencoded` / `express.json`) and request validation with `zod` at the route edge.
  7. Routes, then a test-only router mounted **only** when `ENABLE_TEST_ROUTES=true` (QR-16), then a 404 handler,
     then one error middleware.
- The error middleware maps a database connection failure to the bare text `Database not available. Please try again
  later.` (QR-05, S-04.03.01) and any other error to an error status with a complete "could not be completed" page
  (QR-07, B-19).
- Mail is sent with `nodemailer` (`requireTLS`/opportunistic STARTTLS, `auth` when configured; QR-15); a failed send is
  logged and does not undo the booking (QR-06, S-03.02.04). `/health` runs `SELECT 1` and `transporter.verify()` (QR-21).
- Configuration is read and validated (zod) once at start; missing session secret or database URL stops the process
  (QR-18); the site address for links comes from configuration only, never `req.hostname` (QR-17, S-04.01.06).
- Business rules (closing time QR-01/S-03.01.05, capacity QR-10, one place QR-09, dietary cut QR-02) live in plain
  TypeScript modules that take values, not `req`/`res`; handlers are thin. The database library is a separate decision.

#### How it meets the requirements
- Serves every story of E-01..E-03 as ordinary routes; wording and outcomes are the handlers' job, not the framework's.
- QR-05, QR-07, QR-08, QR-11, QR-14, QR-15, QR-16, QR-17, QR-18, QR-20, QR-21, QR-24 each map to one named middleware
  or library setting above, so each has one place to test (integration tests with `supertest` against the app object).
- Strains: S-03.03.06 / S-01.01.03 need the legacy reading of a query value (`id`, destination); Express 5's default
  "simple" query parser returns strings or arrays, so each handler parses explicitly (zod) to match legacy.
- Q-04 and Q-06 answered by configuration of `express-rate-limit` and the session TTL, no code change.

#### Costs
- **Build:** low. Express is the most documented Node server; every middleware above is a standard recipe. Perhaps a
  day for the skeleton with headers, session, limiter, error page and health.
- **Run:** one process, no build step beyond `tsc`; sessions in PostgreSQL survive restarts. The rate-limit counter is
  in memory (correct for the single instance here; a store such as `rate-limit-postgresql` if ever scaled out).
- **Test:** `supertest` integration tests start the app in-process without a port; fast in CI (seconds). The parity
  suite needs nothing framework-specific.
- **Learn:** the newcomer must learn that **order of middleware is behaviour**; documented in `app.ts` and held by a
  test that checks headers on a 404 and an error response. Types for `req.body`/`req.session` are loose (`any`, module
  augmentation) unless validated, so the convention is "validate at the edge with zod".

#### Risks and what shows each early
- **Middleware mis-ordered or skipped on some path** (e.g. headers missing on the error page): QR-20 integration test
  over every route including 404 and forced error.
- **`trust proxy` wrong**: all clients share one address (one locks out everyone) or the address is spoofable via
  `X-Forwarded-For`; QR-14 test with two addresses and a forged header.
- **Express 5 ecosystem lag** (a middleware typed or tested only for 4.x; path syntax changed in path-to-regexp 8):
  caught at scaffold by type check and the first integration tests.
- **Loose request typing** lets an unvalidated value reach a rule: lint rule / review convention; unit tests of rules.
- **Session store TTL vs. cookie semantics** giving a fixed rather than idle expiry: QR-11 clock-moved test.

#### Cost of reversing it later
Moderate and contained if the "thin handlers" rule holds: the route files, the middleware wiring (`app.ts`), the error
middleware and session/limiter setup would be rewritten for another framework (roughly the HTTP layer, a few hundred
lines). Business rules, database code, mail, React front end, the parity suite and most `supertest` tests (they speak
HTTP) carry over. The session table and cookie format would change, signing everyone out once.

### DR-04 alternative d: NestJS

#### What it is
- One Node process running **NestJS 11** (`@nestjs/core`, `@nestjs/common`) on its default HTTP adapter
  `@nestjs/platform-express` (Express 5 underneath). TypeScript compiled with `tsc` (or `@nestjs/cli` with SWC).
- The code is cut into Nest **modules**: `AuthModule` (sign-in, sign-out, session guard), `SeminarsModule` (list,
  booking page and booking), `BookingsModule` (cancel page and cancel), `MailModule` (confirmation mail),
  `SettingsModule` (the five site settings), `HealthModule`, and a `TestSupportModule` imported only when an explicit
  setting is on. Each module has controllers (routes), providers (services, injected by Nest's DI container), and
  uses Nest's cross-cutting hooks: **guards** (signed-in check, same-site check), **pipes** (input validation with
  `class-validator`/`class-transformer`, or a `zod` pipe), **exception filters** (error pages), **interceptors**.
- Maintained libraries per floor item, each the Nest-conventional one: `@nestjs/config` with a validation schema
  (QR-18), `@nestjs/throttler` with a PostgreSQL-backed or in-process store (QR-14), `helmet` registered in
  `main.ts` (QR-20), `@nestjs/terminus` with a database indicator plus a small custom SMTP indicator using
  nodemailer's `verify()` (QR-21), `nodemailer` behind a `MailService` provider (QR-15), `nestjs-pino` with `redact`
  paths (QR-08), `express-session` with `connect-pg-simple` so sessions live in PostgreSQL (QR-11),
  `@nestjs/serve-static` to serve the built React bundle and its assets from the same origin (QR-23).
- Data lives in PostgreSQL only (sessions, throttle counters if stored, accounts, seminars, bookings, settings). The
  data-access library is another decision; Nest has first-party wrappers for TypeORM, Prisma recipes, and works with
  Drizzle/Kysely through a plain provider.
- Tests: `@nestjs/testing` builds the application in-process (`Test.createTestingModule`) with providers overridable
  (clock, mail transport), driven by `supertest`; unit tests on plain service classes. Jest is the Nest default; Vitest
  works with `unplugin-swc` for decorator metadata.

#### How it meets the requirements
- **Sign-in and lockout** (S-01.01.01–.11): `AuthController` + `AuthService`; the per-account lock (S-01.01.04/.05,
  D-01) is plain service code; QR-14's per-address limit is `ThrottlerGuard` on the sign-in route only.
- **Return to the page that asked** (S-01.01.03, S-01.03.02, S-03.01.13, B-07): a `SignedInGuard` that redirects to
  sign-in with the destination; the destination check (B-01) is one function in the guard/controller.
- **Booking rules** (S-03.01.05–.12, QR-09, QR-10): `BookingService` in one transaction; Nest adds nothing here and
  does not hinder it. QR-01 via an injected clock provider (overridable in tests).
- **Mail** (S-03.02.01–.05, QR-06, QR-13, QR-15, QR-17): `MailService` provider; the site address comes from
  `ConfigService`, never from the request (QR-17); a failed send is logged and swallowed (QR-06).
- **Failure pages** (S-04.03.01/.02, QR-05, QR-07): one global exception filter maps "database unreachable" to the
  legacy sentence and anything else to an error status with a complete page.
- **Headers and CSRF** (S-04.03.04, B-06, B-16, B-20, QR-20, QR-24): `helmet` globally; a global `SameSiteGuard`
  checking `Origin`/`Sec-Fetch-Site` on every state-changing route plus `SameSite=Lax` session cookie.
- **Test-only routes** (QR-16): `TestSupportModule` is imported by a conditional `forRoot` only when the setting is
  on, so the routes do not exist otherwise; one integration test proves 404.
- **Health** (QR-21): `@nestjs/terminus` `HealthCheckService` with both indicators.
- Strains: Nest's natural style is a JSON API; if pages are server-rendered, `@Render` with a template engine is
  supported but secondary. Economy (brief): Nest brings DI and module ceremony that ~10 routes do not need.

#### Costs
- **Build:** moderate. About six modules, each with module/controller/service files; bootstrap in `main.ts` for
  session, helmet, static files. More files than the route count suggests (roughly 3 per feature).
- **Run:** one process; Nest start-up adds a few hundred milliseconds; memory ~80-120 MB. Negligible here.
- **Test/CI:** in-process app per integration suite (~1 s to build the testing module); `tsc`/SWC build ~10-20 s on
  ubuntu-latest. Decorator metadata needs SWC or `ts-jest` setup; a few minutes once.
- **Learn:** the highest of the server options for a newcomer who does not know Nest: modules, providers, DI scopes,
  guards vs middleware vs interceptors, the request lifecycle order, decorators and `reflect-metadata`. Offset by
  Nest's strong, documented conventions: a newcomer who knows Nest finds everything where expected, and the
  `docs.nestjs.com` techniques pages cover every floor item above.

#### Risks (and what shows each early)
- **Ceremony outweighs the application** (economy). Shows in the scaffold: count files and lines per route.
- **Decorators and ESM/Vitest friction** (`emitDecoratorMetadata`, `experimentalDecorators`, CommonJS output).
  Shows on the first integration test run in CI in the scaffold.
- **Lifecycle surprises**: express-session and helmet are Express middleware registered outside Nest; a guard runs
  after middleware but before pipes; an exception thrown in middleware bypasses some filters. Shows in the QR-05/QR-07
  integration tests with the database stopped.
- **Throttler behind a proxy** keys on the socket address unless `trust proxy` is set. Shows in the QR-14 test.
- **Major-version churn** (Nest majors roughly yearly, tied to Express majors). Shows in dependency update PRs.

#### Cost of reversing it later
- Domain services (`AuthService`, `BookingService`, mail, settings) are plain classes with `@Injectable()`; they move
  with the decorator removed and constructor wiring done by hand. Cheap.
- Controllers, guards, pipes, filters, module files, the bootstrap, the `@nestjs/testing` setup and the throttler and
  terminus wiring are Nest-specific and would all be rewritten: in practice the whole HTTP layer and the integration
  test harness (supertest calls themselves survive). Roughly a third to half of server code.
- The parity E2E suite, the React front end and the database schema are unaffected (they meet the server over HTTP
  and SQL).

## Appendix B: the attack

Written by a subagent that wrote none of the alternatives; it names the requirements it tested each against.

### DR-04 attack: server framework

Read: brief, `DR-04-a..d`, `requirements/requirements.md` (E-01, E-03, E-04, B-, Q-), `docs/quality-requirements.md`.
Severity: fatal = cannot meet a requirement or constraint; serious = meets it only with uncounted work or risk; minor.

#### Findings that apply to every alternative (each alternative failed to count them)

- **X1 Cancel token / booking number leaks into the request log (QR-08, Q-13, S-03.03.01).** Serious for b, c, d; serious for a.
  b, c and d claim pino `redact` paths cover "the cancel token". `redact` removes object keys; it cannot cut a
  substring out of `req.url`, and the default request serializers of pino-http / Fastify / nestjs-pino log the full
  URL, including `?id=<number>` or the token Q-13 may add. Every GET of the cancel page would write it to stdout.
  Needs a custom request serializer (and a QR-08 test that searches for the token in the URL line). a writes its own
  log line and does not say it strips the query either.
- **X2 The address limiter versus the parity suite (QR-14, S-01.01.06, Q-04).** Serious, all four. Every Playwright
  sign-in in CI (sharded, many specs, plus the walkthrough script) comes from 127.0.0.1, so a per-address limit
  sized for attackers trips the suite, and a limit sized for the suite protects nothing. None of the alternatives
  says how the figure, a test-only override, or the key are chosen without creating an unsafe default (QR-18).
  Also: c's `supertest` cannot vary the client address without `trust proxy` + `X-Forwarded-For`, which is exactly
  the forged-header case its own risk list wants refused; b's `inject({remoteAddress})` and a's `light-my-request`
  can. Minor for c beyond X2.
- **X3 Database down during session lookup (QR-05, S-04.03.01).** With sessions in PostgreSQL (b, c, d; a via DR-05)
  the first thing every page request does is a session read; when the database is unreachable the error arises in
  session middleware/plugin, before any handler. It must reach the one place that prints the bare legacy sentence.
  c (Express error middleware receives `next(err)`) and b (`setErrorHandler`) do; a depends on its wrapper order;
  for d see D2.

#### a: no framework (`node:http`)

- **A1 Own claim contradicted: `//cancel.php` (S-03.02.03, S-03.03.06, B-15).** Serious. a says the double-slash address
  "reaches the cancel handler as written" while building the URL with `new URL(...)`. `new URL('//cancel.php?id=1',
  base)` parses `cancel.php` as a host and yields pathname `/`; the mail's link would land on the list. Fidelity is
  this alternative's main argument, and its own parsing breaks the one quirk it names.
- **A2 Economy and convention constraints.** Serious. 250-400 lines of router, body reader with size cap, cookie/
  context builder, HEAD handling, redirect helpers and error wrapper are exactly "what a maintained library does";
  "use the conventional choice unless the design says why" needs a reason, and the reasons given (double slash,
  repeated parameters, cookie-over-query precedence for `id`/`next`, S-01.01.11, S-03.01.02) are handler-level code
  equally possible on any framework (Fastify `ignoreDuplicateSlashes`, a path-normalising hook in Express). Not
  fatal: the brief's rule bites when the design names the library, and a names none for routing.
- **A3 Sessions unspecified (S-01.01.08, S-01.02.01, QR-11).** Serious. Deferred to DR-05, but on raw `http` there is no
  conventional session library; `express-session` can be driven by hand with a fake `next`, or session rotation,
  rolling idle expiry and server-side revocation are hand-written: all uncounted in the 250-400 lines.
- **A4 Every exit must pass the wrapper (QR-20, QR-07, S-04.03.10).** Minor-serious; a names it. A thrown
  `setHeader` (newline in `next`, B-02) or a stream error in `sirv` after headers are sent cannot become the QR-07
  page; needs a `headersSent` branch.
- **A5 Newcomer (brief: maintainable by a newcomer).** Serious: conventions are private and must be documented and
  enforced by tests rather than looked up.

#### b: Fastify 5 + plugins

- **B1 `//cancel.php` not addressed (S-03.02.03, S-03.03.06, B-15).** Serious if the mail keeps the double slash
  (defects rule: it works on legacy, so it is kept unless DR-11 changes the link). find-my-way 404s `//cancel.php`
  unless `ignoreDuplicateSlashes: true` is set; one option, but uncounted and it changes matching for every route.
- **B2 `@fastify/session` + `connect-pg-simple` (QR-11, S-01.03.04, S-01.02.01).** Serious, partly counted (spike).
  `connect-pg-simple` is a factory over express-session's `Store` class; wiring it to `@fastify/session` (which
  exports its own `Store`) is not a documented pairing; with a cookie without `maxAge` the row expiry comes from the
  store's `ttl` (default one day) and must be set to 1440 s and refreshed via `touch`. `saveUninitialized` defaults
  to true, so a row is written for every anonymous visit to the list (S-04.03.04 sets a cookie on first visit,
  so it may be wanted, but it is a write per crawler request). The session secret must be at least 32 characters.
- **B3 `@fastify/csrf-protection` "or" an origin hook (QR-24, B-06, B-16).** Minor: an undecided pair; the token
  variant also needs the sign-in and sign-out forms to carry a token (sign-out is a plain link in legacy, S-01.02.01
  says "from any page"), turning sign-out into a form: an observable change to list.
- **B4 Claims checked.** `inject()` without a port: correct. `reply.redirect` "rejects" bad targets: it does not
  validate; Node's `setHeader` throws on a line break (B-02), which lands in `setErrorHandler`. Encapsulation risk
  is real only if helmet/hooks are registered without `fastify-plugin`; `@fastify/helmet` is wrapped, so global.

#### c: Express 5 + middleware

- **C1 `//cancel.php` not addressed (S-03.02.03, S-03.03.06, B-15).** Serious, as B1: the Express router matches the
  pathname `//cancel.php` against `/cancel.php` and fails; needs a normalising middleware before routes.
- **C2 `no-store` on pages (S-04.03.04).** Minor: not placed anywhere; if pages are a built React `index.html`
  through `express.static`, they get `max-age=0` + ETag, not `no-store, no-cache`.
- **C3 Form parsing (S-01.01.11, S-03.01.02).** Minor: Express 5 `urlencoded` defaults to `extended: false`, so a
  PHP-style `next[]=x` stays a literal key; the observed "redirect to 'Array'" (if kept, not fixed under B-01) needs
  hand code. zod `coerce.number('8abc')` is NaN, so leading-digit reading needs a custom parser (c says so).
- **C4 Claims checked.** Async rejections reach error middleware in Express 5: correct. helmet removes
  `X-Powered-By`: correct. `connect-pg-simple` `get` filters on `expire >= now`, so idle expiry is exact with
  `rolling`/`touch`: correct. path-to-regexp 8 syntax change: correct and relevant (no `*` wildcards).
- **C5 Order is behaviour.** Serious-minor, counted: a 404 or an error thrown before `helmet` misses headers (QR-20).

#### d: NestJS 11

- **D1 Economy (brief: build only what is asked; conventional choice).** Serious: modules, providers, DI, guards,
  pipes, filters and `reflect-metadata` for about ten routes and one role; d counts it but gives no requirement
  that needs DI. About three files per feature raises newcomer cost (d says so).
- **D2 QR-05 with sessions in PostgreSQL.** Serious, under-counted. `express-session` is registered with
  `app.use` in `main.ts`, outside Nest's pipeline; its store error when the database is down goes to Express's
  final handler (500, Express's HTML page), not to the global exception filter, so the bare legacy sentence is not
  shown for every page unless a plain Express error handler is added as well: two error paths for one problem
  (brief: "solve the same problem the same way everywhere"). Same for QR-07 on middleware errors.
- **D3 `//cancel.php` (S-03.02.03, S-03.03.06).** Serious, as C1 (Express router underneath).
- **D4 Rendering (DR-02 interplay, S-04.03.03, QR-12).** Serious if pages are server-rendered React: Nest's `@Render`
  expects a template engine; `renderToString` is hand-wired per controller.
- **D5 Claims checked.** Nest 11 on Express 5: correct. `@nestjs/throttler` has no first-party PostgreSQL storage
  (in-memory only; others are community or hand-written). `@nestjs/terminus` has no indicator for `pg`/Kysely/
  Drizzle; with those the database indicator is custom too. Vitest needs `unplugin-swc` for decorator metadata:
  correct.

#### Worst finding per alternative

- a: its central fidelity claim fails (`new URL` turns `//cancel.php` into a host) while hand-writing a router,
  body parser and session handling that the economy constraint says to take from a library (serious).
- b: `@fastify/session` + `connect-pg-simple` pairing and idle-expiry wiring unproven, and `//cancel.php` 404s by
  default (serious).
- c: `//cancel.php` from the mail 404s without an uncounted normalising middleware; plus X1 log leak (serious).
- d: session-store errors bypass Nest's exception filter, so QR-05 needs a second error path, on top of DI ceremony
  no requirement asks for (serious).

## Appendix C: how the attack's findings on the chosen alternative are handled

- **X1 log leak: adopted.** The request log line is our own one-line serializer (method, path without query, status,
  duration), not a library default. QR-08's test searches the log for a token.
- **X2 limiter and the suite: adopted in DR-10.** The figure is configurable. The safe value is the default; only the E2E
  configuration raises it.
- **X3 database down during session lookup: adopted.** The session store's errors reach the one error handler, which
  answers with the bare QR-05 sentence when the cause is a database connection error.
- **C1 `//cancel.php`: adopted.** A first middleware collapses repeated slashes in `req.url`'s path part by string
  replacement (not `new URL`).
- **C2 `no-store`: adopted.** Every page response sets `Cache-Control: no-store, no-cache`; static files are cacheable.
- **C3 form parsing: adopted.** `express.urlencoded({ extended: false })`; legacy's array quirks of `next` are handled where
  they are observable (S-01.01.11), and leading-digit reading is a small parser.
- **C5 order is behaviour: adopted.** The headers middleware is registered first. A test checks the headers on every route,
  on 404 pages and on error pages.
- **Operator's design review (PR #141), "if we use react router, does this need to change?": no.** Express 5 stays as the host of React Router's Express adapter; its routing role moves to React Router. Spike S4 adds two rules: paths with repeated slashes are redirected (308), not rewritten, because a rewrite breaks hydration; and form bodies are not parsed by Express. C1 and C3 above are superseded by these.
- **Spike S4 follow-up (React Router 8, commit `1e38b7f`).** React Router's built-in origin check refuses a foreign `Origin` with a plain-text 400 before any middleware, so the cross-site check stays in Express, ahead of React Router, and answers 403 in plain text (A8). The database-unavailable sentence is produced by React Router's error hook and root middleware, not by Express (A21).

## Change log

- Created in the design pull request.
- Design review round 1 (operator, PR #141, before approval): asked whether React Router changes this ("if we use react router, as I specified in the other comment, does this need to change?"): Express stays, as the host of React Router's Express adapter; its routing role moves to React Router; Appendix C note added.
- After approval: status line updated to record the operator's approval.
