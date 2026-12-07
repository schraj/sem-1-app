# DR-10: Limiting repeated sign-in attempts beyond the per-account lock

Status: approved by the operator on PR #141 (review of 2026-12-07T06:44:03Z). Replaced in part by
[DR-16](DR-16-sign-in-key-and-password-check.md) (the owner on #197): failures are counted per client address and
account address together, and the password is verified with no connection held; the figures and the rest stand.

Chosen alternative: b.

## Decision

Legacy's per-account lock is kept exactly. Failed sign-in attempts are also counted per client address in PostgreSQL by `rate-limiter-flexible`. An address that passes the limit is refused with the same page and the same message as any failed sign-in, and its password is not checked.

## Summary

- **Chosen:** every attempt takes one unit of its client address's allowance before the password is checked and returns it on success, so failures count, successes do not, and a burst cannot exceed it; attempts on one account are decided one at a time. IPv6 clients count by /64. Defaults: 30 failures in 15 minutes, then a 15-minute block, set by environment. A refused attempt gets status 200 and legacy's message, revealing nothing. A block is logged. Proxies are trusted only by hop count or address list (`true` is refused); only E2E configurations raise the figure.
- **Costs:** one dependency and one table. S-01.01.06 ("no limit by origin") becomes an `approved-change`. Staff behind one shared address share the limit. The two-address test uses 127.0.0.1 and ::1 (spike S2).
- **Rejected:** (a) per-account only fails the floor (QR-14); (c) in-memory counting of every request lets colleagues lock each other out; (d) a reverse proxy limits only when the proxy exists (QR-18).
- **Revisit if** the application runs behind a proxy (set `trust proxy`), or the owner wants a lock an attacker cannot extend (Q-04).

## Read first in the briefing

§2 Walkthrough A, the sign-in steps; §3 Glossary: "lockout"; §4 (Q-04).

## Appendix A: the alternatives

Each alternative was written by a separate subagent that saw none of the others. They are reproduced as written; where the record's decision differs from the alternative's text, the decision and Appendix C govern.

### DR-10 alternative a: As legacy, the per-account lock only

**What it is**
- The only limit on sign-in is legacy's per-account lock (S-01.01.04, S-01.01.05): each account row in PostgreSQL
  carries `failed_attempts` (integer) and `last_failed_at` (timestamptz). A wrong password for an existing,
  unlocked account increments the count and sets the time in one `UPDATE ... RETURNING`. When the count is at 5 or more
  and less than 15 minutes have passed since `last_failed_at`, every attempt fails with the one message and is not
  counted. A successful sign-in sets the count to 0.
- The limits (5, 15 minutes) are server configuration, read once at start-up with the other settings (S-04.01.07).
- Nothing is stored or checked per client address, browser or session. Email addresses that belong to no account are
  never limited (S-01.01.06 kept as legacy has it). No rate-limit library, no Redis, no in-memory store, no
  proxy-header (`X-Forwarded-For`) handling: the Node server needs no notion of the client's address.
- Runs entirely inside the sign-in handler on the Node server and the account table; no extra process or table.

**How it meets the requirements**
- Serves S-01.01.04, S-01.01.05, S-01.01.06, S-01.01.02 (single failure message, nothing reveals a lock) and
  S-04.01.07 / S-04.02.05 (clearing a lock = setting the count to 0 in the database) exactly as legacy behaves, so
  the parity specs for these stories need no exception and `docs/differences.md` gets no entry for sign-in limiting.
- Answers Q-04 with "Keep per-account lock only" and Q-02 with "Keep" (count clears only on success).
- **Strains QR-14 as written.** QR-14 asks for a per-client-address limit "whether or not the email exists", with an
  integration test from two addresses. This alternative does not meet that text. It rests on reading the operator's
  floor ("sign-in ... limit[s] repeated attempts") as satisfied by the per-account lock, the reading Q-04 records.
  Choosing it means rewording QR-14 to "the per-account lock limits repeated attempts on every existing account" and
  its test to "an integration test that the sixth attempt with the right password is refused", and recording the
  assumption as a `question` item for the operator. Unknown addresses remain triable without limit; since they belong
  to no account, guessing them gains nothing but confirms nothing either (the message is identical).
- Leaves the legacy weakness that anyone who knows an address can keep that account locked (S-01.01.06, third
  criterion); this is kept under the defects rule only if one holds that it does not "block the user from finishing a
  task". A reviewer may well hold that it does (a targeted member cannot sign in to book), which would make it a
  defect to fix.

**Costs**
- Build: smallest of any option: two columns, one conditional update, a handful of unit and integration tests
  (lock at 5th, not counted while locked, right password after 900 s, re-lock after one wrong password post-lock).
  Time is injected (a clock function) so the 15-minute wait is tested without sleeping.
- Run: one extra `UPDATE` per failed sign-in; no memory or extra service.
- Test / CI: parity specs for the lock run on both applications unchanged; the 15-minute expiry is `one-side-only`
  on the E2E level (too long to wait) and held by integration tests with a fake clock. No additional CI time.
- Learn: a newcomer reads one function and two columns; nothing about proxies or trusted hops.

**Risks and early signs**
- The operator or the reviewer rejects the reading of the floor: shows at the design gate (Q-04 answer, the attack on
  the draft design). Then a per-client limit must be added, and QR-14 restored to its text.
- Password guessing spread over many accounts (one or two tries each) is never limited, since no account reaches 5:
  shows in logs as many failures from one source; nothing here detects it.
- Denial of sign-in by locking known accounts (S-01.01.06): shows as a member reporting they cannot sign in; the only
  remedy is an administrator clearing the count in the database.
- Concurrent wrong attempts must not lose increments; the single atomic `UPDATE` holds this; a unit test with
  parallel requests would show a race early.

**Cost of reversing it later**
- Low. Adding a per-client limit later is additive: a middleware in front of the sign-in route (e.g. a maintained
  rate-limit package) plus a decision on which proxy hop to trust, an integration test, and one `approved-change`
  entry in `docs/differences.md`. The per-account lock, its columns and its parity specs are untouched. No migration
  of existing data is needed; nothing user-visible changes for a person who is not over the new limit.

### DR-10 alternative b: per-account lock as legacy, plus a per-address limiter in PostgreSQL (rate-limiter-flexible)

#### What it is
- **Two independent rules at sign-in, checked in this order:** (1) a per-client-address limiter; (2) legacy's per-account
  lock (S-01.01.04/05/06 as written: 5 wrong passwords since the last success, 15 minutes from the fifth, attempts while
  locked not counted, count cleared only by a success), kept as columns on the account row exactly as legacy keeps them.
- **The per-address limiter** is `rate-limiter-flexible`'s `RateLimiterPostgres`, using the application's existing `pg`
  pool as `storeClient`, `storeType: 'pg'`, its own table (e.g. `sign_in_limits`) created by the application's normal
  migrations with `tableCreated: true`, so the schema lives under migration control, not created at start-up by the
  library. Key: `signin:ip:<client address>`. It uses the library's "login endpoint protection" pattern: only failed
  attempts consume a point (unknown email, wrong password, locked account, empty fields, all alike); a successful sign-in
  does not consume and does not reset the address counter. Suggested figures (set in the decision record, configurable
  through environment with these as defaults): 30 failed attempts per address per 15 minutes, then the address is
  blocked for 15 minutes (`points`, `duration`, `blockDuration`).
- **Client address** is Express's `req.ip`. `trust proxy` is off by default (the socket address is used); a setting names
  the trusted proxy hops when one is placed in front. `X-Forwarded-For` is never trusted by default.
- **What a blocked address sees:** the same sign-in page and the one message "Sorry, that email address and password do
  not match our records." (S-01.01.02), destination kept (S-01.01.03), HTTP status 429 with `Retry-After`. The password
  is not checked and nothing is counted against the account while the address is blocked, so a blocked attacker cannot
  extend an account's lock.
- **Failure of the store:** if the limiter's query fails, the database is down for the whole application anyway, and the
  request follows the same path as QR-05 (database not available). No in-memory `insuranceLimiter` is configured, so
  there is one source of truth across processes.
- Expired rows are removed by the library's own periodic clean-up (`clearExpiredByTimeout`, default on).

#### How it meets the requirements
- **QR-14** met: unknown addresses are limited per origin; integration test makes N+1 failures from one address (a
  supertest request with a set remote address, or two app instances bound to different loopback addresses) and is
  refused, while a second address is not.
- **S-01.01.02, S-01.01.03, S-01.01.04, S-01.01.05** kept unchanged; the account lock is not touched by this decision.
- **S-01.01.06** changes (unknown addresses become limited; "no limit by where attempts come from" becomes untrue):
  one `approved-change` entry in `docs/differences.md` under the floor; it also answers **Q-04** "add a limit by origin"
  (the attacker still can keep a known account locked from under 30 attempts per 15 minutes per address; Q-04's second
  half, a lock the attacker cannot extend, is not delivered).
- **QR-08**: the limiter key is an address, not a password, session id or token; nothing sensitive logged.
- **QR-05/QR-21**: counters share the one database the health check already watches; no new dependency to monitor.
- Economy: one maintained library, conventional for Node, no hand-written counter; same store as all other state.

#### Costs
- Build: small. One dependency, one migration, ~30 lines of middleware/service wiring, one setting for proxy trust.
- Run: one upsert per failed sign-in and one read per attempt on PostgreSQL; negligible at this application's load.
  No extra container or service.
- Test: unit tests of the decision order (blocked address -> no password check, no account count); integration tests
  against the real PostgreSQL already used in CI (no extra service). **Parity suite:** all specs sign in from one address
  (127.0.0.1) in CI; because only failures count and the lock/unknown-address specs make few failures, the suite stays
  under the limit, but the test-data reset (test-only route, QR-16) must also truncate `sign_in_limits`, or counters
  persisting across specs and shards will cause spurious refusals. No added CI minutes.
- Learn: a newcomer reads one library's documented options (points/duration/blockDuration) and one table; the
  account lock stays readable plain code beside it.

#### Risks and early signs
- **Shared address behind a proxy/NAT** (all staff appear as one address, or as the proxy's address if `trust proxy` is
  set wrong): legitimate staff locked out by one person's typos. Early sign: a test that runs behind a header-setting
  proxy; on deployment, 429 counts in the request log (QR-08) by address.
- **Parity flakiness** from counters left by an earlier spec or shard. Early sign: a spec failing only when run after the
  lock specs; held by resetting the table in setup and a spec that runs the lock specs then a normal sign-in.
- **Library behaviour drift** (table layout or upsert SQL changes across major versions). Early sign: the integration
  test of QR-14 on dependency upgrade; pin the major version.
- **A spec of S-01.01.06 on legacy** makes many unknown-address attempts; on the new application it must be split into
  the legacy pin and the new behaviour (differences + exceptions entries), or kept under the limit.

#### Cost of reversing it later
Low. The limiter sits behind one function called by the sign-in handler; switching to an in-memory or Redis store is a
constructor change (`RateLimiterMemory`/`RateLimiterRedis`) plus dropping one table by migration; removing the per-address
rule removes the middleware call, its tests and the `approved-change` entry. The per-account lock is unaffected either way.

### DR-10 alternative c: legacy's per-account lock plus an in-process per-address limiter

#### What it is
- **Per-account lock, as legacy has it (S-01.01.04, S-01.01.05, S-04.01.07, S-04.02.05).** The failed-attempt count and
  the last-failure instant are columns on the account row in PostgreSQL. A sign-in updates them in the same transaction
  that reads them. Limits are 5 attempts and 15 minutes, read from configuration.
- **Per-address limiter, new (QR-14).** `@fastify/rate-limit` with its default in-memory LRU store, registered only on
  `POST` to the sign-in route (`config.rateLimit` on that route, `global: false`). If the server is Express, the
  equivalent is `express-rate-limit` with its `MemoryStore`. The key is the client address (`request.ip`). The proxy
  setting (`trustProxy`) is off by default and has to be set explicitly to the number of trusted hops, so a forged
  `X-Forwarded-For` cannot pick its own key. Suggested figures: 20 requests per address per 15 minutes, with
  `max` and `timeWindow` read from configuration. The limiter runs before the credentials are looked up, so it counts
  every attempt, whether or not the email exists and whether or not the password is right.
- **What a limited request gets.** The sign-in page again, with the one failure message from S-01.01.02 ("Sorry, that
  email address and password do not match our records.") and the destination kept (S-01.01.03). This is done through
  the plugin's `errorResponseBuilder` / onExceeded hook, which renders the normal failure page. The status is 200, as
  for any other failure, and the `Retry-After` / `x-ratelimit-*` headers are switched off (`addHeaders` all false).
  A limited attempt is not passed to the account check, so it neither counts toward nor extends the account lock.
- **Where it lives.** In the Node process's memory only: no table, no Redis. A restart clears all address counters.
  One process is assumed; nothing is deployed in this run.
- **Tests.** A test-only setting is not needed: limits come from configuration, and the integration test (Fastify
  `inject` with `remoteAddress` set) lowers `max` to 3, exceeds it from address A, gets the failure page without the
  account's count changing, and signs in successfully from address B (QR-14 test as written).

#### How it meets the requirements
- **QR-14**: met directly; unknown email addresses are limited per address (closes R-002 item 6).
- **S-01.01.02**: kept. A limited attempt looks exactly like any other failure, so it reveals neither the limit nor the
  account's existence.
- **S-01.01.04/05, S-04.01.07, S-04.02.05**: unchanged; the lock is legacy's rule in the database. Q-02 and Q-03 stay
  open and are not prejudged.
- **S-01.01.06** (strained): "there is no limit by where attempts come from" becomes untrue. This is one
  `approved-change` entry in `docs/differences.md` (floor item), and its parity criteria get one exception pair.
  The "anyone can keep an account locked" behaviour (Q-04) is only partly addressed: one address is slowed, but an
  attacker with a few addresses can still keep a known account locked. Q-04's second option ("a lock the attacker
  cannot extend") is not built.
- **QR-11, QR-24**: unaffected; the limiter sits beside the CSRF/origin check, not in place of it.

#### Costs
- **Build**: small; one plugin registration, a custom response builder, two config keys, about 30 lines plus tests.
  The library does the counting, windows and LRU eviction; nothing is hand-written.
- **Run**: no extra service; memory is bounded by the LRU's `cache` size (default 5000 keys).
- **Test / CI**: one integration test, milliseconds. **Parity risk**: every E2E spec in CI signs in from 127.0.0.1;
  with 20 per 15 minutes a sharded suite will trip it. CI and local runs therefore set a high `max` through the
  environment (the repository default stays at the safe figure, per QR-18), and one integration test pins the
  default. Legacy specs are unaffected.
- **Learn**: conventional, well-documented plugin; a newcomer needs to know only that it is per route and per process,
  and what `trustProxy` does.

#### Risks, and what would show each early
- **Several processes or a restart reset the counters**: the limit is per process, so N instances allow N times the
  limit, and a restart clears it. Shown early by any design move to more than one instance; the store can then be
  switched to the plugin's Redis store, or a PostgreSQL table.
- **Wrong client address behind a proxy**: with `trustProxy` off behind a reverse proxy, every user shares the proxy's
  address and the whole organisation is limited together; with it set too loosely, an attacker rotates
  `X-Forwarded-For`. Shown by an integration test with forged headers and by the deployment checklist in the README.
- **Shared office NAT**: staff behind one address share the budget, so a burst of honest failures could block
  colleagues for up to 15 minutes, with a message that says the password is wrong. Shown by support reports; the
  figure is configuration.
- **E2E flakiness from the limiter** if the CI override is forgotten: shows at once as sign-in failures late in a shard.

#### Cost of reversing it later
Low. Removing it is deleting one registration, two config keys, one test and the difference entry. Moving to a
shared store is a one-option change in the plugin (Redis) or a small custom store against PostgreSQL; the response
behaviour and the account lock do not change.

### DR-10 alternative d: Legacy's per-account lock plus limiting at a reverse proxy

#### What it is
- **Per-account lock, in the application, as legacy has it** (S-01.01.04, S-01.01.05, S-04.01.07): a failed-attempt
  count and a lock-until instant on the account row in PostgreSQL; five wrong passwords lock for 15 minutes; the limits
  come from configuration. This part is the same code whatever limits by origin.
- **Limit by client address, outside the application:** an nginx reverse proxy (official `nginx` Docker image) sits in
  front of the Node server and applies `limit_req_zone $binary_remote_addr` to `POST /login` only (a `map` on
  `$request_method` gives other requests an empty key, which nginx does not count). Example figures: 10 requests per
  minute per address, `burst=5 nodelay`, `limit_req_status 429`. The counters live in nginx's shared memory, per proxy
  instance; they vanish when nginx restarts.
- The proxy config is a file in the app repository (`deploy/nginx/nginx.conf`) and a service in the local
  `compose.yml`; CI starts the same image. The Node server itself has no origin limit and no knowledge of the proxy,
  except that it must listen only on the proxy's network (not on a public port).
- When the limit is hit, nginx answers 429 with an `error_page` pointing to a small static page served by nginx (it
  cannot render the React sign-in form with the one failure message).

#### How it meets the requirements
- **QR-14** (floor): unknown email addresses are limited per client address; the lock stays as legacy. Met only where
  the application is run behind this proxy.
- **S-01.01.04, S-01.01.05, S-04.01.07** kept exactly. **S-01.01.06** changes (limit by origin added): an
  `approved-change` in `docs/differences.md`; answers **Q-04** "add a limit by origin". Does not address the attacker
  keeping a known account locked (S-01.01.06 third criterion); that stays as legacy.
- **Strains S-01.01.02**: a refused request gets nginx's 429 page, not "Sorry, that email address and password do not
  match our records." on the sign-in form, and the destination (S-01.01.03) is not carried on that page. Both are
  user-visible and must be listed as part of the approved-change.
- **Strains QR-18** ("no unsafe default"): running the Node server directly (`npm start`, the newcomer's first command)
  has no origin limit at all; the safe behaviour depends on how it is run, not on the application.
- **QR-20** headers must still be set by the app (or also by nginx for its own 429 page, a second place for the same
  rule, against "solve the same problem the same way").
- **QR-08**: nginx writes its own access/error log; its format must be checked so it does not log request bodies.

#### Costs
- **Build:** small: about 30 lines of nginx config, a static 429 page, a compose service. No Node library.
- **Run:** one more container/process to operate, configure (`real_ip` / `set_real_ip_from` if another load balancer
  sits in front) and upgrade. Nothing is deployed in this run, so the deployment that would carry it is unspecified.
- **Test:** the QR-14 test cannot be a Node integration test against the app; it must run through the proxy in Docker,
  and "another address is not refused" needs two distinct source addresses (two client containers on the compose
  network, or trusting `X-Forwarded-For` from a test client, which is itself unsafe if left on). Adds roughly a minute of
  CI (pull nginx, start compose, run the check). The parity E2E suite must decide whether the new application is
  reached through nginx; if it is, every spec signing in from one runner address shares one counter, and a full suite
  could hit the limit, so the limit or the specs' sign-ins must be arranged around it.
- **Learn:** a newcomer must know nginx config syntax and that part of the sign-in rule is not in the TypeScript code;
  `docs/conventions.md` must point to it.

#### Risks and early signs
- **Proxy bypassed** (app port exposed, or run without compose): no origin limit. Early sign: a check in CI/health that
  the app refuses connections not from the proxy network; otherwise nothing shows it.
- **Wrong client address** behind another load balancer or NAT: all users share one address and lock each other out,
  or `X-Forwarded-For` is trusted and spoofed. Early sign: 429s in nginx logs for many users at once.
- **Parity suite trips the limit** on CI. Early sign: 429 in the first full E2E run through the proxy.
- **Message mismatch** with S-01.01.02 found unacceptable by the operator at the design gate.
- **Multiple proxy instances** each count separately (limit multiplied). Low risk at this size.

#### Cost of reversing it later
Low in code, moderate in tests and operations: delete the nginx `limit_req` lines (or the proxy service) and add an
in-app limiter on the sign-in route; rewrite the QR-14 test as a Node integration test; remove the 429 page and the
compose service; update the differences entry (the refusal would then show the legacy message). The per-account lock is
untouched either way.

## Appendix B: the attack

Written by a subagent that wrote none of the alternatives; it names the requirements it tested each against.

### DR-10 attack: limiting repeated sign-in attempts beyond the per-account lock (QR-14)

Read: brief.md, decisions.md, alts/DR-10-a..d, `requirements/requirements.md` (S-01.01.01..07, S-04.01.07, S-04.02.05,
Q-02..Q-04), `docs/quality-requirements.md` (QR-05, QR-08, QR-14, QR-16, QR-18, QR-20, QR-21). Legacy source not opened.

#### Common to all four
- **S-01.01.06 third criterion / defects rule.** Every alternative keeps "anyone can keep a known account locked". No
  limit keyed only on address prevents it: b (30 failures/15 min) lets one address keep 6 accounts locked, c (20/15 min)
  4, d (10/min, burst 5) about 30. If the reviewer holds that a locked-out member "is blocked from finishing a task"
  (booking), all four leave a defect the rule says to fix. **serious** for all; none counts the cost of that ruling.
- **CI reality (QR-14, S-01.01.02/04/05/06, S-04.02.05).** None counts the failed sign-ins of the real suite. A rough
  count of one shard's sign-in specs: S-01.01.02 (4-5 failures), S-01.01.04 (4 tests x 4-6), S-01.01.05 re-lock (6-7),
  S-01.01.06 ("however many", 6-10), S-01.01.10 empty fields (1-2), S-04.02.05 (5+): about 45-60 failures, all from
  127.0.0.1, inside 15 minutes; plus every booking spec's successful sign-in. Any per-address default under about 60
  failures (or about 100 attempts, if successes count) will trip inside one shard.
- **Client address depends on DR-02/DR-04.** If the new front end is served through a dev server or proxy that forwards
  to the API (DR-02 b in local runs and possibly CI), every request arrives from the proxy's address and `trust proxy`
  must be on in exactly those runs. None of b, c, d states how its test and CI shapes match the default shape.
- **IPv6.** Keying on the full address lets one host rotate within its /64. b, c (Fastify), d key the full address.
  **minor** (nothing is deployed), but it bears on QR-14's "cannot be tried without limit".

#### a: as legacy, per-account lock only
- **QR-14 (floor), as written: fatal.** QR-14 requires a per-client-address limit "whether or not the email exists",
  with a two-address integration test. a does not meet it and proposes to reword the requirement to fit the design.
  The floor is the operator's ("decided; do not reopen"). Q-04 can record the per-account reading, but changing a
  published QR to match the chosen design reverses the order requirements -> design.
- **Own claim checked:** "guessing [unknown addresses] gains nothing". It is true that the message is identical. But the
  real gap is spraying *known* addresses: up to 4 tries per account never lock, and each successful sign-in by the
  owner clears the count (S-01.01.05) and gives the attacker 4 more. Nothing limits this. **serious** against the
  floor's intent ("limit repeated attempts").
- **Proposed QR-14 test duplicates S-01.01.04's** (the sixth attempt with the right password refused); the floor item
  would hold no test of its own. **minor**.
- Strengths confirmed: no exception, no differences entry, parity unchanged, smallest build; reversal is additive.

#### b: account lock plus rate-limiter-flexible on PostgreSQL
- **CI: serious.** "The suite stays under the limit because only failures count": unsupported. The count above
  (45-60 failures per shard) exceeds 30. While blocked, b does not check the password, so a *later* spec's correct
  sign-in is refused with the failure message, out of order with the spec that caused it. The fix proposed
  (truncate `sign_in_limits` in the test-data reset) is a global wipe: with parallel Playwright workers it resets
  counters mid-spec for others, and it goes against the brief's per-prefix data isolation. Not counted.
- **QR-14 test, Express: serious.** "supertest with a set remote address": supertest cannot set the socket address;
  `req.ip` with `trust proxy` off is the socket. The options are to turn `trust proxy` on in the test (it then does not
  test the default the floor protects) or to bind to 127.0.0.2 (works on Linux, not on macOS without an alias, so
  `npm test` fails for a newcomer on a Mac). Unless DR-04 picks Fastify (`inject({ remoteAddress })`).
- **Library claims: minor errors.** `storeType: 'pg'` is not a documented value; the documented values for
  RateLimiterPostgres are 'pool' / 'client' / 'sequelize' / 'typeorm' / 'knex' (a `pg.Pool` is 'pool'). With
  `tableCreated: true` the migration must reproduce the library's internal table (key, points, expire) exactly; a
  change of that layout in a major version breaks it silently until the QR-14 test runs (b names this risk). A store
  error rejects with an `Error`, while running out of points rejects with a `RateLimiterRes`; the handler must tell
  them apart, or a database fault reads as "blocked" rather than QR-05. Not counted.
- **S-01.01.02 third criterion ("message and response are the same in every case"): minor/serious.** b returns 429 and
  `Retry-After` for a blocked address while every other failure is 200. That does not reveal whether an account
  exists, but it makes the response differ. It must be an explicit part of the approved-change. The parity driver
  reads only what a user sees, so it would not catch the 429.
- **Q-04:** answers "add a limit by origin" but not "a lock the attacker cannot extend". b says so honestly.
- Run cost and newcomer cost claims hold; the shared database keeps QR-21 unchanged, as claimed.

#### c: account lock plus an in-process limiter (@fastify/rate-limit / express-rate-limit)
- **First priority and S-01.01.01: serious.** c counts every POST, successes included: 20 per 15 minutes per address.
  Staff behind one office NAT signing in at the start of the day will exceed 20. The 21st member, with the right
  password, gets "do not match our records" (by design, status 200, no headers). They cannot sign in and have no hint
  why: a new way to be blocked from a task legacy allows. c lists NAT as a risk but frames it as "honest failures";
  under c, successes alone trip it.
- **CI: serious.** c sets a high `max` in CI and local runs. That avoids the trip (good, and QR-18-compatible), but
  every parity run then runs with the floor effectively off, and nothing above integration level shows the default.
  Forgetting the override fails late in a shard, as c says.
- **Library claims: minor errors.** In @fastify/rate-limit, `errorResponseBuilder` returns an object that is *thrown*,
  and `onExceeded` is a notification hook that cannot shape the reply. Rendering the normal sign-in page with 200 needs
  a route-level error handler that recognises the limiter's error, not only the builder. Both `addHeaders` and
  `addHeadersOnExceeding` must be switched off. The claim "express-rate-limit with its MemoryStore" is offered as the
  equivalent of an LRU bounded by `cache`. That is wrong: MemoryStore is a per-window map with no size bound. It also
  counts every request unless `skipSuccessfulRequests` is set.
- **Per-process state:** a restart clears the counters; N processes give N times the limit. This is acknowledged, and
  acceptable since nothing is deployed. **minor**.
- Fastify `inject({ remoteAddress })` does make the two-address QR-14 test cheap: c's test claim holds for Fastify.

#### d: account lock plus nginx `limit_req` in front
- **QR-18 (no unsafe default): fatal as written.** `npm start` or any run without compose has no origin limit. The
  floor's protection depends on how the app is launched, and nothing in this run deploys the proxy. QR-14 is then "met
  only where run behind this proxy". The QR-14 integration test cannot run against the application alone.
- **S-01.01.02 / S-01.01.03: serious.** A refused attempt gets nginx's static 429 page: other wording, no destination,
  and no email offered again. All of this is user-visible, so it widens the approved-change beyond "a limit exists".
  Claim checked: "nginx cannot render the form with the one message" holds for HTML form posts (DR-02 a/c). Under
  DR-02 b (SPA + fetch) the client could map 429 to the message, so d's cost depends on DR-02, which it does not say.
- **QR-20: serious.** nginx's own 429 page must carry CSP, no-framing and nosniff (`add_header ... always`): a
  second place for the same rule, against "same problem, same way". QR-20's "every route" test must go through nginx.
  QR-08: nginx's access log must be checked, as d notes.
- **CI: serious.** 10/min with burst 5 counts every POST to the sign-in path. Every booking spec signs in through the
  UI, so a shard will hit 429 within a minute. The parity suite must either bypass nginx (then the tested shape is not
  the floor's) or raise the limit. The two-address test needs extra containers or a trusted `X-Forwarded-For`, which d
  itself calls unsafe. Its claimed "about a minute of CI" excludes this rework.
- **Economy / newcomer:** one extra component and configuration language for one rule; part of the sign-in rule lives
  outside TypeScript. The path `POST /login` presumes DR-11 (legacy's is `/login.php`). **minor**.

#### Worst finding per alternative
- a: fatal: it does not meet QR-14 (a floor item) and proposes to reword the requirement to fit the design.
- b: serious: the suite's own failed sign-ins (about 45-60 per shard from 127.0.0.1) exceed 30, and the proposed
  global table wipe breaks parallel spec isolation; supertest cannot vary the address under Express.
- c: serious: it counts successful sign-ins, so 20 colleagues behind one address lock each other out with a misleading
  "do not match" message, and CI must run with the floor turned off.
- d: fatal: QR-18 fails, because the limit exists only when run behind a proxy that nothing in this run provides; it
  also changes S-01.01.02's message and needs QR-20 headers in a second place.

## Appendix C: how the attack's findings on the chosen alternative are handled

- **Suite failures exceed 30 per shard: adopted.** The E2E configuration sets the limit to 1 000. The integration test of
  QR-14 uses the default figure, so the floor is shown at its real value. Nothing truncates the table between specs.
- **supertest cannot vary the address: adopted.** The QR-14 integration test starts the server on `::` and connects over
  127.0.0.1 and over ::1, which are two different client addresses on Linux and macOS. A spike confirms this on the
  runner.
- **`storeType: 'pg'` claim: corrected.** It is `storeType: 'pool'` with the application's `pg.Pool`.
- **Store error versus block: adopted.** A rejection that is an `Error` goes to the error handler (QR-05); a
  `RateLimiterRes` means blocked.
- **429 and `Retry-After`: rejected.** A blocked attempt gets status 200 and the same page and message, so S-01.01.02's
  "same in every case" holds.
- **Anyone can keep a known account locked (S-01.01.06): kept as legacy has it.** Q-04's second half is for the owner.
- **Spike S2 (after the attack): confirmed.** Two loopback addresses work on macOS and the runner (spike
  `spike/address-limit`). The address is normalised before use as a key, and the attempt after the allowed number of
  failures is refused.
- **Design attack F1, F6, F7, F8 (reviewer): adopted.** The allowance is taken before verification and returned on success. Attempts per account are serialised. IPv6 clients are keyed by /64. Proxy trust accepts a hop count or address list only. A blocked address is logged, and the README gives the SQL that clears it.

## Change log

- Created in the design pull request.
- After approval: status line updated to record the operator's approval.
- After approval, stage 9 (part review, fix group G1): the build does not use the library's own clean-up that
  Appendix A's alternative (b) names (`clearExpiredByTimeout`), which keeps ended rows an hour longer than A19 allows;
  the application deletes ended rows every minute and an empty count after a success. The alternative's text is left as
  written; see `docs/design-changes.md`, entry 8.
- After approval, answers round (the owner on #197): the key the failures are counted under, and how attempts on one
  account are decided one at a time, are replaced by DR-16; status line updated. See `docs/design-changes.md`, entry 16.
