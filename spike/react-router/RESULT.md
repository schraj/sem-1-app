# Spike: React Router v7 framework mode as a classic server-rendered form application

Question: can React Router 7 (framework mode, Vite, SSR on), hosted in Express 5, behave exactly
like a classic server-rendered form application (document POSTs whose response is the result page,
full-document links, strict nonce CSP, Express session, bare error text)?

**Short answer: mostly yes, with two hard limits caused by hydration itself:**

- **Once the client router hydrates, reloading a POST result page re-sends a GET, not the POST.**
  The router (and `<ScrollRestoration>`) call `history.replaceState` on start, and Chromium turns a
  POST history entry into a GET entry on any `replaceState`. Only a page with no client JS, or a
  monkey-patched `history.replaceState`, keeps reload-re-POST.
- **A path that the server rewrites (`//login` → `/login`) breaks hydration.** The client router
  matches `window.location` (`//login`), finds no route, logs a hydration error and replaces the page
  with its 404. With hydration, the slash middleware must **redirect** (308), not rewrite.

Both disappear if the application ships **no client JavaScript at all** (omit `<Scripts/>`): then
every point passes, including `script-src 'self'` with no nonce. React Router is then only a
server-side router/renderer with typed loaders and actions.

Throwaway code; never merged.

## Versions

| Thing | Version |
|---|---|
| Node / npm | 26.13.0 / 11.20.0 |
| react-router, @react-router/dev, @react-router/express, @react-router/node | 7.18.7 (latest 7.x; 8.5.3 is the latest overall) |
| react / react-dom | 19.3.1 |
| vite | 8.4.1 (rolldown) |
| express / express-session / connect-pg-simple / pg | 5.3.0 / 1.19.0 / 10.0.0 / 8.23.1 |
| typescript / tsx | 5.9.3 (RR 7 peer range is `^5.1 \|\| ^6`) / 4.23.15 |
| @picocss/pico | 2.1.1 |
| PostgreSQL | 17.12 (docker `postgres:17`) |
| Playwright / Chromium | 1.65.2 / 159.0.8154.6 (from `sem-1-tools`), launched with `--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost` |

## Files

- `server.ts` – Express 5: security headers + nonce → slash middleware → `express-session` with `connect-pg-simple` → static assets → `createRequestHandler` with `getLoadContext`. Switches: `NO_SCRIPTS=1`, `CSP_NO_INLINE=1`, `SLASH_REDIRECT=1`, `DEV=1` (Vite middleware mode), `BUILD_DIR`.
- `app/root.tsx` (Layout with `header/main/footer`, `links()` → Pico, `ErrorBoundary`), `app/entry.server.tsx` (nonce to `ServerRouter` and `renderToPipeableStream`, `onAllReady`), `app/entry.client.tsx` (`VITE_PATCH_HISTORY` experiment), `app/nonce.tsx`, `app/context.ts` (`AppLoadContext` type).
- `app/routes/*` – home (index, with index-route forms), login, logout, book/:id, boom, dberror, dberror-resource, thrown-response, mismatch (probe).
- `app/domain/booking.ts` – plain domain module (imports `node:crypto`, carries a marker string).
- `verify.mjs` – the Playwright check (35 checks); `probe-replacestate.mjs`, `probe-discovery.mjs`; `runs/*.txt` – outputs.

Run: PostgreSQL on port 39532 (`docker run -d --name sem-1-spike-rr-pg -e POSTGRES_PASSWORD=spike -p 39532:5432 postgres:17`), `npm ci && npm run build && PORT=39540 NODE_ENV=production node --import tsx server.ts`, then `node verify.mjs http://localhost:39540 prod` (Playwright is loaded from `$AGENTIC_WORKSPACES/sem-1-tools`; add `--no-scripts` for a `NO_SCRIPTS=1` server).

Variants run (all against the same PostgreSQL):

| Run file | Build / server | Result |
|---|---|---|
| `runs/prod.txt` | production build, nonce CSP | 31/35: D5 (reload re-POST), K1/K2 (rewritten slashes) and Z2 (their hydration errors) fail |
| `runs/prod-slash-redirect.txt` | same, slash middleware redirects 308 | 34/35: only D5 fails; zero console errors, zero CSP violations |
| `runs/prod-patch-history.txt` | `history.replaceState = () => {}` in entry.client, no ScrollRestoration | D5 passes; K1/K2/Z2 fail (rewrite, not redirect) |
| `runs/prod-no-scripts-csp-self-only.txt` | `<Scripts/>` and `<ScrollRestoration/>` omitted, CSP `script-src 'self'` | **33/33** (no hydration checks) |
| `runs/prod-csp-no-inline.txt` | scripts on, CSP `script-src 'self'` | 5 inline scripts blocked per page, never hydrates |
| `runs/build-dev-react.txt` | `react-router build --mode development` (React dev build) | as prod, plus the error message is serialized into the page in development |
| `runs/vite-dev-server.txt` | Vite dev server in middleware mode | as dev build |

## Answers

| # | Point | Answer | How verified |
|---|---|---|---|
| 1 | Express host, middleware first, session through `getLoadContext` incl. `regenerate`/`destroy` | **Yes** | D0–D4, E1–E2, F1–F3: anonymous session exists before sign-in; after sign-in the session id changed and the old row is gone from the `session` table; home shows the user (session read back from PG); sign-out clears the cookie and deletes the row |
| 2 | Document POSTs after hydration; result page rendered by the action; reload re-sends POST; no `.data` | **POST: yes. Reload re-POST: no while hydrated** | D1/D2/F1/G1/G2/H1: after hydration every submit is a main-frame request, method POST, `resourceType` document, status 200, no redirect, result rendered from `actionData`. D5: `page.reload()` sends **GET** (prod, dev, slash-redirect); sends **POST** with no client JS or with the history patch. `probe-replacestate.txt` shows the cause. Z1: no `.data` and no `/__manifest` request except the deliberate non-`reloadDocument` `<Link>` |
| 3 | Full-document links | **Yes, per link**; no global switch | C: `<Link reloadDocument>` and a plain `<a href>` both give a document GET; a `<Link>` without it fetches `/book/1.data` (client navigation). Plain `<a>` is fine in RR7 (it is just HTML; the router does not intercept it) |
| 4 | Strict nonce CSP; inline scripts; no-inline possible? | **Yes with nonce; no-inline only without client JS** | A-run lists the inline scripts (below); zero `securitypolicyviolation` events and zero CSP console messages in prod, dev build and Vite dev. With `script-src 'self'` and scripts on: 5 inline scripts blocked, page never hydrates (`prod-csp-no-inline.txt`). With `<Scripts/>` omitted: no inline script, 33/33 |
| 5 | Pico classless via `links()`, `body > main` | **Yes** | A3/A4: body children `header, main, footer`; 300 CSS rules; `body > main` max-width 1200px; `button` cursor pointer; stylesheet served from `/assets/…css`, same origin, no failed request |
| 6 | 500 page from root ErrorBoundary; bare text response | **500: yes. Bare text: only from a resource route** (or Express) | I1/I2: thrown error in loader and in action → HTTP 500, full Layout page from `ErrorBoundary`, message not in the HTML in production. J: a UI route loader returning `new Response(text)` is **unwrapped into loader data and the component renders** (`/dberror`: full page, `content-type` text/html, the route's own component). A thrown `Response` renders the ErrorBoundary (`/thrown-response`: 503, full page). A **resource route** (module with a `loader` and no default export) sends the Response body as is (`/dberror-resource`: 200, exactly the text) |
| 7 | Hydration console errors, prod and dev | **None on normal pages**, after one fix | Z2 per variant; only `//login` and `/book//2` (rewrite case) error. The fix needed: `<Links>` gets the nonce from `ServerRouter` on the server but none on the client → dev React reported an attribute mismatch on the stylesheet `<link nonce>`; resolved by reading the nonce on the client from `document.querySelector("script[nonce]").nonce` and passing `<Links nonce={nonce}/>` on both sides. Probe L1 (`/mismatch`) shows the check bites: prod logs minified #418 via `onRecoverableError`, dev logs "Hydration failed because the server rendered text didn't match the client" |
| 8 | Domain module used by several loaders/actions, kept out of client bundle | **Yes, plain `.ts` works; `.server.ts` is the conventional guard** | `booking.ts` (used by home and book loaders/actions) is absent from `build/client` (marker grep). If a component imports it, the build **succeeds** with only a warning ("node:crypto externalized for browser") and the marker lands in the client bundle. If a component imports a `*.server.ts` module, the build **fails** ("Server-only module referenced by client"). Use `*.server.ts` (or a `.server/` directory), the React Router convention; `vite-env-only` is not needed |

## Inline scripts React Router 7 emits (production, per page)

All five carry the nonce when it is given to `ServerRouter` (and `renderToPipeableStream`), `<Scripts nonce>`, `<ScrollRestoration nonce>`:

1. `<ScrollRestoration>`: `((storageKey2, restoreKey) => { … history.replaceState({key}, "") … })(…)` (classic).
2. `<Scripts>`: `window.__reactRouterContext = {basename, future, routeDiscovery, ssr, isSpaMode}; …stream = new ReadableStream(…)` (classic).
3. `<Scripts>`: module script `import "/assets/manifest-….js"; import * as route0 …; window.__reactRouterRouteModules = …; import("/assets/entry.client-….js");`.
4. `ServerRouter` stream transfer: `window.__reactRouterContext.streamController.enqueue("…loader data…")` (classic, one or more).
5. `ServerRouter` stream transfer: `window.__reactRouterContext.streamController.close()`.

Vite dev server: the module script imports `virtual:react-router/inject-hmr-runtime` instead; same count. Also `<link rel=modulepreload nonce>` × 5 and `<link rel=stylesheet nonce>`.
No `'unsafe-inline'`, no hash. A hash is not possible: scripts 2 and 4 contain per-request data.

## Exact CSP that worked (response header, every response)

```
default-src 'self'; script-src 'self' 'nonce-<16 random bytes, base64, per request>'; style-src 'self'; img-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'
```

With `<Scripts/>` omitted (no client JS): `script-src 'self'`, no nonce, worked with zero violations.
Vite dev server only: add `; connect-src 'self' ws://localhost:<hmr port>` (the HMR websocket is
otherwise blocked by `default-src`), and set `server.hmr.port` (default 24678).
Also sent: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: same-origin`.

## Session pattern

`express-session` (store `connect-pg-simple` on a `pg.Pool`, `createTableIfMissing`) runs before the
React Router handler. Do **not** put `req.session` itself into the load context: `regenerate()` replaces
it and `destroy()` removes it, so a captured object goes stale. Put a small API that closes over `req`:

```ts
getLoadContext: (req, res) => ({
  db,
  cspNonce: res.locals.cspNonce,
  session: {
    userId: () => req.session?.userId,
    signIn: (userId) => new Promise((ok, ko) => req.session.regenerate((err) => {
      if (err) return ko(err); req.session.userId = userId; ok(); })),
    signOut: () => new Promise((ok, ko) => req.session.destroy((err) => {
      if (err) return ko(err); res.clearCookie("sid"); ok(); })),
  },
}),
```

typed with `declare module "react-router" { interface AppLoadContext { … } }`. Actions `await
context.session.signIn(id)` and then return the result page's data. express-session saves the session
and sets `Set-Cookie` when the adapter ends the response, so no extra step is needed. Without the
`v8_middleware` flag the context is this plain object (the 5th argument of `handleRequest` in
`entry.server.tsx` too, which is how the nonce reaches `ServerRouter`).

## Gotchas

1. **Reload of a POST result re-sends GET once hydrated** (see top). The router's `createBrowserHistory` writes `{idx}` and ScrollRestoration writes `{key}` with `replaceState`; one `replaceState` is enough (`probe-replacestate.txt`). Patching `history.replaceState = () => {}` before hydrating and dropping `<ScrollRestoration>` restored it in this spike, but the router then keeps no `idx` in history state; back/forward consequences were not tested. Not recommended.
2. **The adapter builds the request URL from `req.originalUrl`** and the `Host` header (`X-Forwarded-Host` with `trust proxy`). A rewrite middleware must change `req.originalUrl`, not only `req.url`. With hydration, prefer a 308 redirect (passes, zero errors); a rewrite works server-side but the client router then 404s and logs #418.
3. **`request.url` comes from `Host`.** Never build links from it. It also feeds React Router's own **CSRF check on actions**: a POST whose `Origin` differs from `request.url`'s origin gets **400 Bad Request** (tested: `Origin: http://evil.example` → 400). Behind a proxy that changes `Host`, configure `trust proxy` or `allowedActionOrigins`.
4. **Do not parse bodies in Express before the handler** (`express.urlencoded`): the adapter streams `req` into the `Request`; actions call `request.formData()`.
5. **Index-route forms:** `<Form method="post">` in an index route renders `action="/?index"` and reaches the index action. A plain `<form method="post">` without `action` posts to `/`, which React Router sends to the **parent (root) route's** action: **405 Method Not Allowed** here. Give plain forms an explicit `action`, or use `<Form reloadDocument>`.
6. **`.data` endpoints exist regardless.** Every route answers `GET /path.data` with its loader data (turbo-stream) and `POST /path.data` runs its action (tested: `POST /login.data` signs in and returns the action data). The app never calls them with `reloadDocument` everywhere, but they are part of the attack surface (same data and checks as the page; floor items such as rate limits must sit in the action or Express, not in page-only code).
7. **Route discovery:** the default `routeDiscovery: { mode: "lazy" }` makes every hydrated page fetch `/__manifest?paths=…` for the `<Link>`s it renders (`probe-discovery.txt`). Set `routeDiscovery: { mode: "initial" }` in `react-router.config.ts`.
8. **`<Links>` nonce hydration mismatch** (dev React only reports it): fixed as in point 7. Under `style-src 'self'` the stylesheet does not need a nonce at all, but `<Links>` adds the context nonce automatically.
9. **Bare text responses** need a resource route or Express middleware; a UI route's loader `Response` is unwrapped into loader data, and a thrown `Response` goes to the ErrorBoundary. For "database unreachable on every page", an Express middleware before the handler is the simplest single place.
10. **Development mode serializes thrown error messages into the page** (`SECRET_DETAIL` visible in dev builds and the Vite dev server; sanitized to "Unexpected Server Error" in production). E2E against a dev build will see different hydration data, not different visible text.
11. **Future-flag warnings** on every build (`v8_middleware`, `v8_splitRouteModules`, `v8_viteEnvironmentApi`, `v8_passThroughRequests`, `v8_trailingSlashAwareDataRequests`); RR 8 is already current. Choosing 7.x means a later migration; `@react-router/dev` 7.x also caps TypeScript at 6.
12. **`renderToPipeableStream` with `onAllReady`** sends the whole document at once; the loader data still arrives through the inline `enqueue` scripts (they need the nonce).
13. A UI route's `headers` from a loader `Response` are not applied to the document (`/dberror` stayed `text/html`); use the route `headers` export.
14. Vite dev server opens an HMR websocket on port 24678 by default; set `server.hmr.port`.

## Recommendation for the design

If reload-of-a-POST-result re-sending the POST is a behaviour to keep, the hydrated SPA runtime works
against it. Two clean options: (a) React Router 7 framework mode **without `<Scripts/>`** (server-only
rendering, no client JS, CSP `script-src 'self'`), which passed every check; or (b) the plain
Express + React SSR of `spike/ssr-hydrate`, which has no client router to call `replaceState` (reload-re-POST was not tested in that spike).
