# DR-05: Sessions and password storage

Status: approved by the operator on PR #141 (review of 2026-12-07T06:44:03Z).

Chosen alternative: b.

## Decision

**Sessions:** a sign-in is a server-side session in PostgreSQL, held by `express-session` with `connect-pg-simple`. The browser holds an opaque, signed session cookie that is `HttpOnly` and `SameSite=Lax` and has no expiry date. The session ends after 1 440 seconds without a request, or when the browser closes.

**Passwords** are stored only as argon2id hashes.

## Summary

- **Chosen:** the session row holds the account id and the name copied at sign-in, as legacy. A new session id is issued at each sign-in; sign-out deletes the row. A first visit still gets a cookie (S-04.03.04). The session secret is at least 32 characters.
- **Passwords:** argon2id (`argon2` package; m = 19 MiB, t = 2, p = 1). Every failed sign-in, including an unknown address or a locked account, runs one verification, so all failures take the same time. Administrators set passwords with a script that prompts for them.
- **Costs:** one table and two maintained libraries. "Store the password as typed" becomes "run the password script" (`unobservable-fix` with QR-22; B-03, B-04). Double-click safety comes from DR-06, not the session.
- **Rejected:** (a) plain-text passwords fail QR-22; (c) a stateless cookie stays valid after sign-out unless every session of the account ends; (d) a JWT in local storage survives closing the browser (QR-11).
- **Revisit if** sign-in must be shared across servers without the database.

## Read first in the briefing

§2 Walkthrough A, the steps for signing in and out; §3 Glossary: "lockout"; §4 (session length question).

## Appendix A: the alternatives

Each alternative was written by a separate subagent that saw none of the others. They are reproduced as written; where the record's decision differs from the alternative's text, the decision and Appendix C govern.

### DR-05 alternative a: As legacy (server-side session in PostgreSQL, plain-text passwords)

#### What it is
- **Session:** `express-session` on the Node server, with `connect-pg-simple` as its store, so session data lives in a
  `session` table in the same PostgreSQL database (sid, sess JSON, expire). The browser holds only an opaque, random,
  signed session id in one cookie (`sid`), set without `Expires`/`Max-Age` so it ends with the browser, as legacy's
  `PHPSESSID` does. Cookie flags: `HttpOnly`, `SameSite=Lax`, `Secure` when served over HTTPS (legacy sets none; B-20,
  B-06; the floor and QR-24 require at least this). Signing secret from the environment; start refused without it
  (QR-18).
- **Session content, as legacy:** `accountId` and the account's `name` copied at sign-in (S-01.03.01, Q-05 kept as
  legacy). Idle limit 1 440 s, rolling: `rolling: true`, `cookie.maxAge` unset, store `ttl` 1 440 s refreshed on each
  request; `connect-pg-simple` prunes expired rows on a timer, and an expired row is never accepted (QR-11, S-01.03.04).
- **Sign-in:** on success `req.session.regenerate()` then fill it (S-01.01.08: a pre-chosen id never becomes signed
  in); a failed attempt leaves the current session untouched. **Sign-out:** `req.session.destroy()` and clear the cookie
  (S-01.02.01: the old id is dead server-side even if replayed).
- **Passwords, as legacy:** `accounts.password` holds the password in plain text; sign-in compares the typed value with
  the stored one by exact string equality (`crypto.timingSafeEqual` on equal-length buffers). No hashing library.
  Legacy's loose numeric comparison (B-04) is not reproduced: the comparison is exact.
- React reads "who am I" from a small `GET /api/session` that returns the name or nothing; it never sees the id.

#### How it meets the requirements
- Serves S-01.01.01, S-01.01.08, S-01.02.01, S-01.03.01..04 and QR-11 directly: the behaviour is legacy's model, so
  the parity specs (sign in, sign out, sign in as another, booking after expiry) need no difference entries for sessions.
- S-01.01.04..06 (per-account lock) are unaffected: they live on the account row, not the session.
- QR-08: the session id never appears in the log (express-session does not log it; the request logger must redact the
  `Cookie` header). QR-24 is helped by `SameSite=Lax` but still needs an Origin check or token on POSTs (DR elsewhere).
- **Strains / breaks QR-22** ("stored only as a salted, slow hash") and leaves **B-03** unfixed. B-03 is a defect that
  exposes data (every password readable from a database copy or backup), so the defects rule requires fixing it; this
  alternative therefore cannot be adopted as written for passwords without the operator overriding QR-22. Its session
  half stands on its own.
- Q-06 answered "as legacy" (24 min idle, ends with the browser); Q-05 answered "keep the copy".

#### Costs
- **Build:** smallest possible. Two maintained packages (`express-session`, `connect-pg-simple`), one migration for the
  session table, about 40 lines for sign-in/sign-out. No hash parameters to choose, no migration of seed passwords.
- **Run:** one indexed read of the session row per request and one write when it is touched (rolling); negligible at
  this size. Prune timer runs in-process. No extra service (no Redis).
- **Test:** unit test of the exact compare; integration tests for regenerate-on-sign-in, destroy-on-sign-out, idle
  expiry with a moved clock (QR-11). No slow hashing in tests, so CI time is unchanged. The QR-22 test cannot pass.
- **Learn:** conventional Express pattern; a newcomer finds it in any tutorial. Plain-text passwords need no
  explanation but will surprise any reviewer.

#### Risks, and what shows each early
- **Password exposure (certain, not a risk):** any database dump, backup or log of the seed script reveals every
  password; shown immediately by the QR-22 integration test and by the design attack. This is the decisive weakness.
- **Rolling expiry semantics differ subtly from PHP's** probabilistic GC (legacy may keep a session longer than 24 min);
  shown by the QR-11 test and a parity spec only if one waits that long (would be `one-side-only`).
- **Session table growth** if pruning is off: shown by a row count check in the health or integration tests.
- **Cookie lost behind a proxy without `trust proxy`** when `Secure` is set: shown by the first E2E sign-in in CI.

#### Cost of reversing it later
- **Sessions:** low to moderate. Moving to a signed/encrypted cookie or another store touches the session middleware
  configuration, the session-table migration and the expiry tests; route code that reads `req.session.accountId` is
  unchanged.
- **Passwords:** moderate and growing with time in service. Switching to hashing needs a hashing library (e.g.
  `argon2` or `bcrypt`), a migration that hashes every stored password (possible because they are plain text), a change
  to the seed/test-data scripts, and a new compare. Until done, every backup taken meanwhile stays a liability that no
  code change can recall.

### DR-05 alternative b: Server-side session in PostgreSQL, opaque HttpOnly SameSite cookie, argon2id passwords

#### What it is
- **Sessions:** `express-session` (or `@fastify/session` if the server framework is Fastify; same store interface) with the store `connect-pg-simple`. A session is a row in a `session` table (`sid` text primary key, `sess` jsonb, `expire` timestamptz, index on `expire`) created by an ordinary migration, not by the store's `createTableIfMissing`. The row holds `accountId` and `name` copied at sign-in (as legacy copies the name, S-01.03.01, Q-05) and nothing else.
- **Cookie:** one cookie (e.g. `sid`) carrying only a random identifier signed with `SESSION_SECRET`; `HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` when the configured site address is https; **no Expires/Max-Age**, so it ends with the browser as legacy's does. `saveUninitialized: false`: a visitor gets no session row until sign-in.
- **Idle limit:** store TTL 1 440 s with `rolling`/`touch`, so each request moves `expire` on; a row past `expire` is never returned (exact check in the read query), and a periodic prune deletes old rows. The figure lives in configuration, cited by the decision record.
- **Sign-in:** on success `req.session.regenerate()` then set `accountId`/`name` (new identifier every sign-in, S-01.01.08); a failed attempt does not touch the session. **Sign-out:** `req.session.destroy()` deletes the row and the cookie is cleared; a replayed old cookie finds no row (S-01.02.01).
- **Passwords:** `argon2` (node-argon2, prebuilt native binaries) with `type: argon2id` and its default parameters (m=64 MiB, t=3, p=4), stored in PHC string form in `accounts.password_hash`. Verification is `argon2.verify(hash, typed)`: exact string comparison, no trimming. For an unknown address the server verifies against a fixed dummy hash so every failure takes about the same time and still gets the one message (S-01.01.02).
- **Administration:** since accounts stay rows added in the database (S-04.02.03, Q-15), a small CLI `npm run set-password -- <email>` (prompting, not an argument) writes the hash. The sample-data script stores precomputed hashes of the seeded passwords.
- Lockout counters stay on the account row as legacy has them; this decision does not change that rule.

#### How it meets the requirements
- **S-01.01.01, S-01.01.02, S-01.01.08, S-01.01.10:** sign-in on the server; regenerate stops fixation; a failure leaves an existing sign-in as it was.
- **S-01.02.01:** sign-out destroys the server row, so "the ended session does not become signed in again if the browser presents it later" holds exactly, not just as a cookie deletion.
- **S-01.03.01–04, S-03.01.13, QR-11, Q-06:** browser-session cookie plus exact 1 440 s idle expiry reproduces legacy's inferred lifetime deterministically; testable by moving the clock (the store compares against `Date.now()`) or by setting `expire` in the past.
- **QR-22 / B-03:** salted slow hash; nothing recoverable. **B-04** (numeric passwords compared as numbers) disappears: verification is exact. It is not observable with seeded data, so it belongs in `docs/differences.md` as an `unobservable-fix` citing `login.php:21`.
- **QR-18:** the app refuses to start without `SESSION_SECRET` and the database address. **QR-08:** the session id is never logged (log the account id instead); the cookie value is signed and opaque.
- **QR-24 / B-06 / B-16:** `SameSite=Lax` stops another site's cross-site POST (booking, sign-out as POST) from carrying the cookie. **It is not enough on its own:** a sign-out reached by a GET link is still sent with a Lax cookie on top-level navigation, and a cross-site sign-in POST needs no cookie. So sign-out must be a POST (a form button that reads "Sign out") and state-changing routes also need an `Origin`/`Sec-Fetch-Site` check; that check is a separate decision.
- **S-03.01.12** strains: PHP's file sessions serialise requests from one browser; express-session does not. A double-click giving one booking must come from the database rule (QR-09), not from the session layer.
- **S-04.02.03** changes for the administrator: "the password is stored as typed" becomes "set with the CLI"; a database reader can no longer see passwords. List it with QR-22's difference.
- Extra capability, not built unless asked: ending all sessions of an account (`DELETE FROM session WHERE sess->>'accountId' = …`).

#### Costs
- **Build:** small; two maintained libraries configured, one migration, one CLI script (~40 lines), sign-in/sign-out handlers. About a day including tests.
- **Run:** one indexed row read per request and one `expire` update (touch) per request; negligible at this size. argon2id at 64 MiB costs ~50–100 ms and 64 MiB per concurrent sign-in; acceptable behind the attempt limits (QR-14).
- **Test / CI:** unit tests of hash and verify; integration tests (real PostgreSQL in CI, already needed) for regenerate, destroy, idle expiry, cookie attributes. Hashing in tests is slow: seed fixtures use precomputed hashes, and the test-only account-creation route may hash with low parameters only when test routes are on. Adds seconds, not minutes, to CI. The E2E driver signs in through the form on both applications, unchanged.
- **Learn:** conventional Express pattern; a newcomer finds it documented everywhere. The one thing to learn is that the session is a table row.

#### Risks and early signs
- **Native build of `argon2` fails** on a developer machine or a runner image: shows in the scaffold's first CI run and first `npm ci` on macOS. Fallback: `@node-rs/argon2` (same PHC format, no rehash needed).
- **Lax cookie mistaken for full CSRF protection:** shows in the QR-24 integration tests (foreign-Origin sign-in POST, cross-site sign-out) if they are written before the handlers.
- **Clock disagreement between Node and PostgreSQL** in expiry: shows as a flaky QR-11 test; keep all expiry comparisons on one clock (the store's).
- **Session table growth** if prune is misconfigured: visible as row count in the health/integration checks; low impact at this scale.
- **Memory spike under a burst of sign-ins** (64 MiB each): shows in a load smoke test; lower `memoryCost` (e.g. 19 MiB, t=2) if seen.

#### Cost of reversing it later
- **Session mechanism:** low. Code touches the session through `req.session` only; swapping store (e.g. Redis) is one configuration line; moving to stateless tokens would change sign-out and expiry handlers, their tests and the `session` table migration, and would lose server-side revocation. Existing sign-ins are simply lost (members sign in again).
- **Password hashing:** low to moderate. PHC strings record algorithm and parameters, so parameters can change with rehash-on-next-sign-in (`argon2.needsRehash`); moving to another algorithm needs both verifiers during a transition. Reverting to plain text is not an option (QR-22).

### DR-05 alternative c: Stateless sealed session cookie, passwords hashed with bcrypt

#### What it is
- **Session = one cookie, no session table.** On a successful sign-in the server issues one cookie (`sid`) that holds a
  small payload sealed with `iron-session` (v8, framework-agnostic `getIronSession(req, res, opts)`; built on
  `iron-webcrypto`: AES-256-CBC encryption plus HMAC-SHA-256 integrity). Payload: `accountId`, `name` (as at sign-in),
  `issuedAt`, `lastSeenAt`. Nothing about the session is stored in PostgreSQL or in memory.
- **Cookie attributes:** `HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` when the configured site address is https, and
  **no `Expires`/`Max-Age`**, so it ends when the browser closes. The seal's own TTL is set to 0 (no fixed lifetime).
- **Idle limit:** every request that reads the session checks `now - lastSeenAt <= 1440 s` (the figure goes to the
  decision record and config, `SESSION_IDLE_SECONDS`); if past, the session is treated as absent and the cookie is
  cleared; if not, the cookie is re-sealed with a new `lastSeenAt` (sliding expiry). The clock is injected for tests.
- **Sign-out:** the server sends the cookie cleared (`Max-Age=0`). Sign-in always issues a fresh seal, replacing any
  previous one; a failed sign-in leaves the existing cookie untouched.
- **Secret:** `SESSION_SECRET` (>= 32 chars) from the environment; the app refuses to start without it. iron-session
  accepts a map of secrets by id, so a key can be rotated by adding a new one and later dropping the old one.
- **Passwords:** `accounts.password_hash` holds a bcrypt hash (`bcrypt` npm package, native with prebuilt binaries;
  cost 12 in production, `BCRYPT_COST` lowered to 4 only in test/dev config). Verify with `bcrypt.compare`. For an
  unknown email the server still compares against a fixed dummy hash so response time does not reveal which addresses
  exist. The test-data script and the operator's "add an account" SQL instructions use a small CLI
  (`npm run hash-password`) to produce the hash. The wrong-password count and lock time stay on `accounts` (unchanged
  by this decision).

#### How it meets the requirements
- **S-01.01.01, S-01.01.07, S-01.01.08:** sign-in, inactive accounts, re-sign-in as someone else all map onto "issue a
  new seal". A browser-chosen identifier cannot become signed in: the server only accepts seals it made (fixation moot).
- **S-01.03.01:** the name shown is the one in the seal, i.e. as at sign-in, exactly as legacy (a rename shows at the
  next sign-in). A removed account keeps showing until sign-out or idle end, also as legacy; the booking route must
  re-read the account and treat a missing one as signed out.
- **S-01.03.02/.03/.04, QR-11:** idle 24 min exact and browser-close end are met; integration test with a moved clock.
- **S-01.02.01 (strained):** "the ended session does not become signed in again if the browser presents it later".
  The browser drops the cookie, so a normal browser meets it; but a *copy* of the cookie taken before sign-out remains
  valid until its idle limit passes, because nothing on the server remembers the sign-out. A parity spec that saves
  the cookie, signs out and replays it would fail on the new application unless a per-account `session_epoch` column is
  added (which then signs out every browser of that account, an observable difference from legacy).
- **QR-24, B-06:** `SameSite=Lax` + `HttpOnly` plus the Origin check of the CSRF decision; sign-out must become a POST.
- **QR-08:** the cookie value never appears in logs (redact the `cookie` header). **QR-18:** missing secret = no start.
- **QR-22, B-03:** bcrypt, salted and slow. **B-04** disappears (exact comparison) - needs a `differences.md` entry.
- **Concurrency (S-03.01 "one browser session handled one after another"):** there is no per-session lock as PHP has;
  a double-click is two parallel requests. QR-09's database constraint must make the second one get the duplicate
  message, as legacy shows.
- **QR-14** (per-address limit) is not served: it needs its own store (a different decision).

#### Costs
- Build: about 60 lines (session helper, middleware, idle check), one migration column, one hash CLI. No session table,
  no clean-up job, no store wiring.
- Run: no DB round trip per request for the session; a re-seal (microseconds) per request. bcrypt cost 12 is ~250 ms
  CPU per sign-in on one core; native addon must build on ubuntu-latest and macOS (prebuilt, normally no compile).
- Test/CI: seeding many accounts with cost 12 is slow, hence the lower test cost; one extra test proves production
  config refuses cost < 10. Idle tests need the injected clock. No extra containers.
- Newcomer: iron-session's API is small; "where is my session?" ("in the cookie, sealed") must be stated in the design,
  and that logout cannot revoke a stolen cookie.

#### Risks and early signs
- **Replay after sign-out / no server-side revocation** (S-01.02.01, a stolen cookie, an account removed by an
  administrator). Early sign: write the replay spec first; if the operator requires it, this alternative fails it.
- **Secret leak = forgeable sessions for every account.** Early sign: the QR-18 test and a secret-scan in CI.
- **bcrypt 72-byte limit:** characters past byte 72 are ignored, so a long password that differs only there signs in
  (legacy compares the whole string). Early sign: a unit test with a 73+ byte password; reject or pre-hash if it matters.
- **Native addon breakage** on a Node upgrade. Early sign: CI install step; `bcryptjs` is the drop-in fallback.

#### Cost of reversing it later
- To server-side sessions: replace the session helper and middleware with a store-backed one, add a table and clean-up;
  routes that use `session.accountId`/`session.name` do not change if the helper's interface is kept. Users are signed
  out once. Low to moderate.
- To another hash (e.g. argon2): hashes carry their algorithm prefix, so verify-old/rehash-on-sign-in migrates without a
  flag day. Low.

### DR-05 alternative d: JWT in local storage, sent as a bearer token

#### What it is
- **Sign-in.** The React sign-in page posts `{email, password}` as JSON to `POST /api/session`. The server (Node)
  looks the account up in PostgreSQL, applies the per-account lockout (counters on the `accounts` row, S-01.01.04/05)
  and a per-address limit (`rate-limiter-flexible` with its PostgreSQL store, QR-14), verifies the password with
  **`argon2`** (argon2id, library defaults; hash in `accounts.password_hash`, QR-22), and answers with a JWT signed
  HS256 by **`jose`** with the secret `SESSION_SECRET` (refuse to start without it, QR-18).
- **Claims:** `sub` (account id), `name` (the account's name *at sign-in*, S-01.03.01), `jti` (random id), `iat`,
  `exp` = now + 24 min (QR-11 idle limit).
- **Storage in the browser:** `localStorage["session"]`. A small `api()` wrapper adds `Authorization: Bearer <token>`
  to every API call. The header component reads `name` from the decoded token to show "Signed in as <name> | Sign out".
- **Sliding idle expiry:** every authenticated API response carries a fresh token (new `exp`) in a response header; the
  wrapper replaces the stored one. A token unused for 24 min expires; the server checks `exp` exactly.
- **Sign-out:** `DELETE /api/session` writes the `jti` (and its `exp`) to a `revoked_tokens` table, checked on every
  authenticated request; the client removes the stored token and goes to the list. Expired rows are deleted on write.
  Without this table a signed-out token would stay valid until `exp`, failing S-01.02.01.
- **Sign-in required (booking only, S-01.03.02):** the booking route in React checks for a token; if absent it
  navigates to `/login?next=/signup?id=N`. The booking `POST` without a valid token gets 401; the wrapper clears the
  token and navigates to sign-in *without* the seminar (S-01.03.03 as legacy has it).
- Nothing is in a cookie. Server-side state: `accounts` counters, `revoked_tokens`, the rate-limiter table.

#### How it meets the requirements
- **Serves:** QR-24 / B-16 / B-06 largely by construction: a cross-site form or image cannot attach a bearer token, so
  booking, cancel-while-signed-in and sign-out cannot be forged; sign-in CSRF is blocked because a foreign page cannot
  write our `localStorage` (the endpoint must still refuse non-JSON/cross-origin posts, i.e. no CORS). S-01.01.08:
  every sign-in mints a new token; no fixation possible. S-01.03.01 / Q-05: name frozen at sign-in, as legacy.
  QR-22, QR-14, QR-18 as above. QR-08: the `Authorization` header must be redacted in the request log.
- **Strains:**
  - **QR-11 / S-01.03.04 "ends when the browser is closed": not met.** `localStorage` survives closing the browser; a
    member returning within 24 min is still signed in. `sessionStorage` would end on close but is per tab, so a second
    tab (e.g. the cancel link opened from mail, or "open in new tab") is not signed in: a different observable
    behaviour. Either way it is a difference to list or a `req:question` on Q-06.
  - **S-01.02.01** needs the server-side revocation table: the "stateless" benefit is mostly lost.
  - **S-01.03.02 / S-01.01.03** redirects happen in the browser, not as HTTP 302; the page always loads first. Parity
    specs read the final URL and page, so this is invisible to them, but nothing works without JavaScript.
  - **S-04.03.04** (cookie on every first visit) disappears: an `approved-change`-worthy improvement, but must be listed.
  - **XSS exposure:** any script injected into the page can read the token and use it from anywhere until it expires.
    QR-20's CSP (no inline script, `script-src 'self'`) becomes the main defence for sessions.

#### Costs
- **Build:** small: `jose` + `argon2` + ~60 lines of wrapper and middleware, plus the revocation table and the token
  refresh in the wrapper. Client-side route guards for the booking page.
- **Run:** one indexed lookup per authenticated request (revocation), same order as a session table.
- **Test / CI:** unit tests for claims, expiry, refresh and revocation; integration tests with a clock override for
  the 24-min limit. Parity drivers sign in through the page, so no extra E2E time; a new-only test must prove that a
  token from before sign-out is refused (replay via `request` with the old header).
- **Learn:** JWT is widely known, but a newcomer must learn three local rules (sliding refresh header, revocation
  check, redact the header in logs) that a cookie-session library would have hidden.

#### Risks and early signs
- Browser-close behaviour differs from legacy: a parity spec that closes the context and reopens would show it; a
  Playwright test with `storageState` reuse shows it on day one.
- Token theft via XSS: watch CSP violation reports in E2E (fail on any `securitypolicyviolation`).
- Multi-tab refresh race (two tabs refresh concurrently; one keeps an older but still valid token) — harmless while
  revocation is per `jti` of the latest token only if sign-out revokes all tokens of the sign-in; mitigate by a
  `sid` claim shared by refreshed tokens and revoking by `sid`. A test signing out in one tab and acting in the other
  shows it early.
- Forgetting to redact `Authorization` in logs: QR-08's log test catches it.

#### Cost of reversing it later
Moderate. Change the server middleware (bearer -> cookie session), the sign-in/sign-out endpoints, the client `api()`
wrapper and header component, drop `revoked_tokens`, and add CSRF protection (SameSite + Origin check) because cookies
would then be sent cross-site. Password hashing (`argon2`) and the lockout/rate-limit tables are untouched. Parity specs
and drivers are untouched (they use pages only); the QR-24 and QR-11 integration tests are rewritten.

## Appendix B: the attack

Written by a subagent that wrote none of the alternatives; it names the requirements it tested each against.

### DR-05 attack: sessions and password storage

Attacker read: brief.md; alts DR-05-a..d; `requirements/requirements.md` (E-01, S-03.01.12/13, S-04.02.03, S-04.03.04/05/11,
Q-04/05/06/15, B-03/04/06/16/20); `docs/quality-requirements.md` (QR-08..QR-24). No legacy source opened.
Severity: fatal = cannot meet a requirement or constraint; serious = meets it only with uncounted work or risk; minor.

#### Alternative a: as legacy (express-session + connect-pg-simple, plain-text passwords)
1. **fatal: QR-22, B-03, defects rule.** Plain-text storage exposes every password to anyone with a dump or backup. That is
   a defect the rule says to fix, and QR-22 is a "fix" item whose test cannot pass. The alternative admits this, and says its
   session half "stands on its own". That is not an option here: as written, it cannot be adopted.
2. **serious: B-04 claim is inconsistent.** It calls itself "as legacy" but drops the loose numeric comparison and lists no
   difference for it. This needs an `unobservable-fix` entry citing `login.php:21`, with reviewer agreement. Whether B-04
   meets the fix rule at all (loses, corrupts or exposes data; blocks a task) is not argued.
3. **serious: QR-24, B-06, S-01.02.01.** It does not say that sign-out becomes a POST. A GET sign-out with a `SameSite=Lax`
   cookie is still sent on top-level cross-site navigation, so `<a href>` or `window.location` from another site signs the
   member out. It defers the Origin check to "DR elsewhere" but does not count the sign-out change.
4. **serious: S-03.01.12, AC 1.** The claim that "the parity specs need no difference entries for sessions" overlooks one
   thing: PHP file sessions handle one browser's requests one after another, and express-session does not. A double-click
   gives one booking plus duplicate messages only if the database rule (QR-09) turns the second insert into the duplicate
   message. This is not mentioned.
5. **minor: QR-11, S-01.03.04, idle refresh.** The rolling touch fires on every request that passes the session
   middleware, including the `GET /api/session` "who am I" call. Background refetches from React (refetch on focus, polling)
   would keep a sign-in alive with no user action. Legacy refreshes only on page loads. The alternative does not say which
   requests touch the session.
6. **minor: QR-08.** express-session's `debug` output (enabled by `DEBUG=express-session`) prints session ids. The
   redaction rule must cover it, not only the `Cookie` header.
7. **minor: S-04.03.04.** `saveUninitialized` is unstated. Its default (true) keeps legacy's "cookie on first visit" but
   writes one row per anonymous visitor and crawler. Its cost is not counted.
8. **minor: own claim.** "Unit test of the exact compare" with `timingSafeEqual` on "equal-length buffers": the length
   check before the call leaks the password length through timing. That is trivial next to plain text, but the claim of
   constant time is wrong.

#### Alternative b: express-session + connect-pg-simple, argon2id
1. **serious: S-04.02.03, Q-15, differences.** The administrator's path changes from "password stored as typed, signs in
   at once" to "run a CLI". That is observable to a user kind (Administrator). The alternative files it under the QR-22
   difference, but B-03 is not observable from the pages, so the entry must be an `unobservable-fix`. That kind needs the
   legacy citation and the reviewer's agreement before merge. These costs are not counted. The CLI also needs a
   database connection and secrets handling (QR-18), and it is code no story asks for beyond what QR-22 makes necessary.
2. **serious: S-03.01.12, AC 1.** Correctly named as a strain, but the cost is pushed onto QR-09. The second submission of
   a double-click must produce legacy's duplicate message, not a 500 from a unique-violation. That mapping is work this
   alternative depends on and does not count.
3. **minor: QR-24, S-01.02.01, S-01.03.01.** Sign-out becomes a POST form button that reads "Sign out". The wording stays,
   but the element changes from link to button, so the drivers on the two sides find it differently. That is acceptable
   only if the driver finds it by text and does not translate between the two. List it as part of the QR-24 difference.
4. **minor: S-04.03.04.** With `saveUninitialized: false`, there is no cookie until sign-in. That drops the AC "every page
   sets a session cookie on first visit" with no difference entry.
5. **minor: QR-11.** This has the same unspecified idle-touch scope as a.5. Also, connect-pg-simple checks expiry against
   Node's clock rounded up to whole seconds (`Math.ceil(Date.now()/1000)`, compared with `to_timestamp`). "Exact
   1 440 s" therefore holds to within 1 s. This is harmless, but the clock-risk text locates the clock wrongly.
6. **minor: run cost.** At 64 MiB per verification, the per-address limit (QR-14) does not cap memory under a burst of
   sign-ins from many addresses or for unknown emails, because the dummy hash is verified too. The alternative names a
   fallback of 19 MiB. Choose the parameters in the decision record rather than "library defaults".
7. **minor: own claim.** "`@fastify/session`, same store interface": connect-pg-simple is built by passing in
   express-session's `Store` class, so using it with Fastify is not a drop-in. Library facts checked and correct:
   node-argon2's defaults (m=64 MiB, t=3, p=4), `needsRehash`, and `@node-rs/argon2` reading the same PHC strings.
8. **minor: B-04.** Same as a.2: the `unobservable-fix` entry is forced by hashing, but the rule's test (exposes data /
   blocks a task) is not argued for B-04 itself.

#### Alternative c: stateless iron-session cookie, bcrypt
1. **fatal (as written): S-01.02.01, AC 2.** "The ended session does not become signed in again if the browser presents it
   later" is an acceptance criterion that a parity spec must hold on both sides. A copy of the cookie stays valid after
   sign-out until the idle limit. The proposed fix, a per-account `session_epoch`, signs out every browser of the account,
   and that breaks S-03.01.12, AC 2: two sessions of one account coexist and act independently, which is observed in
   legacy. Neither variant meets both stories without a server-side record per session. That record is the table this
   alternative exists to avoid.
2. **serious: own claim about iron-session v8, QR-11, S-01.03.04.** "Seal TTL 0 and no `Expires`/`Max-Age`" does not
   follow. In v8, the cookie's `maxAge` is derived from `ttl`, and `ttl: 0` yields a very long-lived persistent cookie. A
   browser-session cookie needs `cookieOptions.maxAge: undefined` set explicitly. The decision record must verify this
   against the library docs and pin it with a test that the cookie has no `Expires`/`Max-Age`. Without that test, QR-11's
   "ends when the browser is closed" silently fails.
3. **serious: secret compromise.** One leaked `SESSION_SECRET` lets someone forge a signed-in session for any account,
   with no server-side way to revoke it short of rotating the key, which signs everyone out. With a server-side store, a
   leaked signing key alone gives no valid session. Mentioned, but its weight against QR-18 and B-03-style exposure is not
   counted.
4. **serious: S-04.03.11 and Q-05.** "The booking route must re-read the account and treat a missing one as signed out"
   changes observable legacy behaviour. In legacy, the booking page shows "Name:" empty and the submission fails
   unhandled. The change needs a difference entry of an allowed kind, and none is named. Arguably it fixes a
   blocks-a-task defect, but that must be argued, and a legacy pin is needed.
5. **serious: S-03.01.12, AC 1.** The same database dependency as b.2. It is named, but the duplicate-message mapping is
   not counted.
6. **minor: bcrypt and the legacy rule "matches as typed" (S-01.01.01, AC 3).** Bytes beyond 72 are ignored, so two long
   passwords that differ only after byte 72 both sign in. That differs from legacy's exact compare. The alternative names
   this but decides nothing. Pre-hashing or a length check is undecided work. `BCRYPT_COST=4` in test is a
   production/test divergence that QR-18 must guard (it is named).
7. **minor: QR-11.** Each request that reads the session re-seals the cookie. Parallel requests race to set it; the last
   writer wins, which is harmless. The touch scope is the same as a.5.
8. **minor: S-04.03.04.** No cookie before sign-in. The AC is dropped without an entry, as b.4.

#### Alternative d: JWT in localStorage, bearer header
1. **fatal: QR-11, S-01.03.04, Q-06.** `localStorage` survives closing the browser, so "ends when the browser is closed"
   is not met. `sessionStorage` is per tab, so a cancel link opened from the mail (a new tab) shows "Sign in" in the
   header where legacy shows "Signed in as …" (S-01.03.01). Neither is an allowed difference kind, so either is a
   regression. The alternative itself admits that a `req:question` or a difference would be needed.
2. **serious: S-01.03.01, S-01.03.04.** The header reads `name` from the decoded token in the browser. After the idle
   limit, or after sign-out in another tab, the page still shows "Signed in as …" until an API call fails, unless the
   client checks `exp` against its own clock, which may be skewed. In legacy, the next page load shows the true state.
3. **serious: QR-11 idle semantics.** The token is refreshed only on authenticated API responses. Browsing the public
   list may send no token, so it does not extend the sign-in, while legacy extends it on every page. Conversely, any
   background API call extends it. The 24-minute rule therefore depends on client wiring nobody specified.
4. **serious: economy constraint, S-01.02.01.** Revocation by `jti` misses earlier refreshed tokens, which stay valid
   until `exp`. The fix it names is a shared `sid` claim plus a revocation table, plus a refresh header, plus client
   storage rules. That is a hand-written server session, which express-session or iron-session would provide maintained.
   "Do not hand-write what a maintained library does" is strained. The "stateless" benefit is gone, as it admits.
5. **serious: QR-24, QR-20.** Any script injection can read the token and replay it from anywhere until `exp`. CSP becomes
   the only barrier. The claim that a bearer token blocks forgery is correct, including sign-in CSRF: a foreign page cannot
   read the response or write to our storage. It holds only while no route accepts form-encoded or `text/plain` posts.
6. **serious: S-01.03.02, S-01.01.03.** Sign-in redirects happen in the browser. A request for the booking page
   returns 200 and then redirects, where legacy answers with a redirect from the server. Parity specs read only the final
   page, so they hide this, but S-04.03.04 and the "not processed" rules must be held on the server separately.
7. **minor: scope creep.** It specifies `rate-limiter-flexible` for QR-14 and decides the per-address limit (Q-04), which
   belong to another decision. S-04.03.04's "cookie on first visit" is dropped and called "approved-change-worthy", but that
   kind is reserved for floor and appearance items, so it is a regression to list.
8. **minor: QR-08.** Every log path must redact the `Authorization` header (it is named). A leaked token is a full
   sign-in until `exp`.

#### Worst finding per alternative
- a: fatal. Plain-text passwords fail QR-22 and leave B-03 unfixed, against the defects rule.
- b: serious. The administrator's "add an account" path (S-04.02.03) changes and needs an `unobservable-fix` entry
  with reviewer agreement, plus a CLI, and neither is counted.
- c: fatal. With no server-side state, S-01.02.01 (replay after sign-out) cannot be met without breaking S-03.01.12 AC 2.
- d: fatal. localStorage survives browser close (QR-11, S-01.03.04), and sessionStorage breaks the signed-in header in a
  new tab (S-01.03.01).

## Appendix C: how the attack's findings on the chosen alternative are handled

- **Administrator path (S-04.02.03), `unobservable-fix`: adopted.** The difference is listed with B-03, citing legacy's
  plain-text storage and compare, and needs the reviewer's agreement before merge. The password script prompts and never
  takes the password as an argument.
- **Double-click (S-03.01.12 AC1): adopted in DR-06.** The seminar lock queues the second submission, which gets the
  duplicate message.
- **`saveUninitialized`: adopted.** It is true, so every first visit gets a cookie as in legacy (S-04.03.04). The cookie's
  flags (HttpOnly, SameSite) differ from legacy's; this is part of the QR-24 difference.
- **Sign-out as POST: rejected.** The link stays as in legacy, unprotected (DR-11); B-06 is fixed for sign-in only.
- **argon2 memory: adopted.** Parameters are m = 19 MiB, t = 2, p = 1 (OWASP's minimum for argon2id), set in this record.
- **`@fastify/session` claim: moot.** The framework is Express (DR-04).
- **Which requests touch the session: adopted.** Every request that reaches a page or form handler; static files and
  `/health` are served before the session middleware.
- **Design attack F15 (reviewer): rejected.** Session rows for cookieless visits are kept, because they preserve S-04.03.04. They expire after the idle period and are pruned. Their number is bounded by requests in 24 minutes, which is negligible at this size.
- **Design attack F3, F17, F19 (reviewer): adopted in A2.** An exact match on the email is preferred. Trimming and lower-casing use legacy's character sets. An unreadable hash counts as a failed sign-in.

## Change log

- Created in the design pull request.
- After approval: status line updated to record the operator's approval.
