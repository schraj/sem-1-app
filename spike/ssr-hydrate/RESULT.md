# Spike: whole-document SSR + hydration under a strict CSP

Question: can Express 5 + React 19 render the whole `<html>` on the server, hydrate it
with `hydrateRoot(document, …)` from one same-origin Vite bundle, under a strict CSP,
with Pico classless, and keep native POST forms working with and without JavaScript?

**Answer: yes, all seven points.** Throwaway code; never merged.

## Versions

| Thing | Version |
|---|---|
| Node | 26.13.0 (npm 11.20.0) |
| express | 5.3.0 |
| react / react-dom | 19.3.1 / 19.3.1 |
| vite / @vitejs/plugin-react | 8.4.1 / 6.3.1 |
| typescript / tsx | 7.0.2 / 4.23.15 |
| @picocss/pico | 2.1.1 (`css/pico.classless.min.css`) |
| Playwright / Chromium | 1.65.2 / 159.0.8154.6 (from `sem-1-tools`) |

## Files

- `src/Document.tsx` – the whole document: `<html><head>…</head><body><header/><main/><footer/><script type="application/json" id="props"/></body></html>`. A `useEffect` sets `<html data-hydrated="true">`.
- `src/props.ts` – `serializeProps`: `JSON.stringify(props).replace(/</g, "\\u003c")`.
- `src/client.tsx` – reads `#props` `textContent`, `JSON.parse`, `hydrateRoot(document, <Document {...props}/>)`.
- `src/server.tsx` – Express 5; sets the CSP; `renderToString` + `"<!DOCTYPE html>"`; serves `/assets/client.js` (Vite output) and `/css/pico.classless.min.css` (resolved from `node_modules`); `GET /` and `POST /` (urlencoded) both return a full page. `?probe=…` adds deliberate faults (see below).
- `vite.config.ts` – build with `rollupOptions.input = src/client.tsx`, fixed name `client.js`, no `index.html`.
- `verify.mjs` – main Playwright check; `probes.mjs` – proves the checks can fail; `style-check.mjs` – Pico layout check + `screenshot.png`.

Run: `npm run build && PORT=39142 npm start`, then `node verify.mjs http://localhost:39142`.

## Exact CSP (response header on every response)

```
default-src 'self'; script-src 'self'; style-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'
```

(also `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`). No nonce, no hash, no `'unsafe-inline'`.

## What was verified and how

Chromium launched with `--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost`. Every page records
`console` messages, `pageerror`, failed requests, HTTP >= 400, and `securitypolicyviolation` events
(listener installed with `addInitScript`, so it is present before the document's own scripts).

`verify.mjs` result (production client build and, separately, an unminified development client build): **zero** console errors/warnings, CSP violations, failed requests.

- GET `/`: `<html data-hydrated="true">` appears (hydration ran); title `Home - Seminars`; `head` = meta, meta, title, link, module script; `body` children = `header, main, footer, script#props`; the stylesheet loaded (289 rules) and Pico is applied (`body > main` max-width 1200px at 1280px wide, button `cursor: pointer`).
- Props escaping: message `</script><script>alert(1)</script> <!-- & "quotes" U+2028 é` arrives intact as text; on the wire the props block contains `</script>` and `<!--`; no script ran.
- JS on: fill + click submit → the POST is a navigation request, `resourceType = document`, 200 `text/html`; new page has title `Posted - Seminars`, shows the posted value (including `</script>`), and hydrates again. Navigation log: `GET document /`, `POST document /`.
- JS off (`javaScriptEnabled: false`): same POST, navigation, `document`, 200, posted value shown.

`probes.mjs` (shows the checks bite):
- `?probe=mismatch` (server renders "server", client "client"): dev build logs *"Hydration failed because the server rendered text didn't match the client"*; prod build logs minified error #418 via `onRecoverableError`.
- `?probe=inline-style` (`style={{color:"red"}}`): CSP violation `style-src-attr`.
- `?probe=inline-script`: CSP violation `script-src-elem`; script did not run.

## Answers

| # | Point | Answer |
|---|---|---|
| 1 | React renders whole `<html>` incl. head and body with `header`, `main`, `footer` | **Yes** |
| 2 | Props as `<script type="application/json" id="props">` with `<` escaped | **Yes** |
| 3 | One same-origin Vite script calling `hydrateRoot(document, <Document {...props}/>)` | **Yes** |
| 4 | Under the exact strict CSP | **Yes** – zero violations |
| 5 | No console error, no hydration-mismatch warning | **Yes** – checked with dev and prod client builds |
| 6 | Native `<form method="post">` works with and without JS; POST response is a full page | **Yes** – hydration adds no submit handler |
| 7 | Pico classless from same origin, no CSP violation | **Yes** – and its `body > header/main/footer` layout applies |

The `<div id="root">` fallback was not needed.

## Gotchas

1. **Hydration-mismatch warnings only exist in a development React build.** Vite's production build stays silent on attribute mismatches and reports text mismatches only as minified error #418 through `onRecoverableError`. To catch mismatches in tests, either run E2E against a development client build, or pass `onRecoverableError` and log it as `console.error` (done here) and fail on any console error.
2. **A mismatch makes React re-render the whole document on the client** (the root is the only boundary). The dev build then also logs *"Encountered a script tag while rendering React component…"* because the client recreates the `<script>` elements. One mismatch anywhere is therefore loud, which is good for tests, and costly in production. Keep render output deterministic (no `Date.now()`, `typeof window`, locale-dependent formatting differing between Node and browser).
3. **No React `style={…}` props.** Under `style-src 'self'` the style *attribute* is blocked (`style-src-attr`). All styling must come from the stylesheet. Likewise no inline `<script>` other than the JSON block (JSON blocks are not executed, so CSP does not apply to them).
4. **Use `renderToString` (or `renderToPipeableStream` with `onAllReady` and no Suspense streaming).** Streaming Suspense boundaries makes React emit inline `<script>` for boundary swaps, which this CSP blocks. Not tested here; `renderToString` emitted no inline script.
5. **`<!DOCTYPE html>` must be prepended by the server**; React does not emit it from `renderToString`.
6. **Do not let the client recompute the props differently.** The client renders `serializeProps(JSON.parse(text))`; this round-trips to the same string as the server's because escaping is deterministic. If the escaping ever differs (e.g. adding `>` escaping on one side only), React does not patch `dangerouslySetInnerHTML` on hydration but the DOM text would not match what the client thinks it rendered.
7. **`<title>`:** pass one string (template literal). React 19 documents a development warning when `<title>` gets several children (`{a} - {b}`); not reproduced here. With a single string, title worked on SSR, after hydration and after POST, with no warning. React 19 did not hoist or duplicate the title, link or module script because they are rendered in `<head>` directly; a module script without `async` is not treated as a hoistable resource.
8. **Escape `<` only is enough** for `type="application/json"`: the script-data parser can only end at `</script` or misparse at `<!--`, both need `<`. U+2028/U+2029 are not an issue (JSON.parse, not JS evaluation).
9. Package needs `"type": "module"` so `import.meta.url` typechecks under `module: NodeNext`.
10. npm 11 blocks esbuild's postinstall by default (`npm install-scripts`); tsx and Vite worked without it.

## Nearest variant if needed (not needed)

Hydrating `<div id="root">` inside `body` would break Pico classless layout, because Pico styles `body > header`, `body > main`, `body > footer` directly. It would need either Pico rebuilt from Sass with `$semantic-root-element: "#root"` or a few lines of own CSS copying those rules for `#root > …` (not tested).
