# Spike: per-address sign-in limit with RateLimiterPostgres

Throwaway prototype on branch `spike/address-limit`. It is never merged.

## Versions

| | Mac (local) | CI (`ubuntu-latest`) |
|---|---|---|
| Node | 26.13.0 | 26.13.1 |
| express | 5.3.0 | same (lockfile) |
| pg | 8.23.1 | same |
| rate-limiter-flexible | 11.7.1 | same |
| PostgreSQL | 17.12 (`postgres:17` container) | `postgres:17` service |
| OS | macOS 26.5 | ubuntu-latest, loopback `127.0.0.1/8 ::1/128` |

Files: `app.ts` (the limiter and the route), `migration.sql`, `test.ts` (`npm test`), `outage.ts` (manual database-stop run).

## 1. Two client addresses without proxy headers

When the server listens on `::` (dual stack) with `trust proxy` off, connecting via `127.0.0.1` and via `::1` gives **two different `req.ip` values**:
`::ffff:127.0.0.1` and `::1`. This holds **on the Mac and on the CI runner** (test 1 and test 4 diagnostics).

| Probe | Mac | ubuntu-latest |
|---|---|---|
| `::` listener, connect to 127.0.0.1 | `::ffff:127.0.0.1` | `::ffff:127.0.0.1` |
| `::` listener, connect to ::1 | `::1` | `::1` |
| `::` listener, connect to 127.0.0.2 | ETIMEDOUT | `::ffff:127.0.0.1` (the reply's source is 127.0.0.1) |
| `::` listener, connect to 127.0.0.1 from local address 127.0.0.2 | EADDRNOTAVAIL | `::ffff:127.0.0.2` |
| `0.0.0.0` listener, from local address 127.0.0.2 | EADDRNOTAVAIL | `127.0.0.2` |

The fallback also works on Linux. Use a `0.0.0.0` listener and have the client bind `localAddress: '127.0.0.2'`. This gives `127.0.0.1` and `127.0.0.2`. CI ran test 4 with `ADDR_MODE=v4alias`, and it passed. **On macOS this fallback does not work** unless someone runs `sudo ifconfig lo0 alias 127.0.0.2`. Only `127.0.0.1` is configured there.
**Recommendation:** use `::` with `127.0.0.1` and `::1`. It works on both platforms with no setup.

Note: connecting *to* 127.0.0.2 does not give a second address. The source address has to change, either by a different address family or by `localAddress`.

## 2. Table layout for `tableCreated: true`

The layout comes from `lib/RateLimiterPostgres.js`. `_getCreateTableStmt` contains:

```
key varchar(255) PRIMARY KEY, points integer NOT NULL DEFAULT 0, expire bigint
```

The queries the library runs:
- upsert: `INSERT INTO "<table>" VALUES ($1, $2, $3) ON CONFLICT(key) DO UPDATE SET points = CASE …, expire = CASE … RETURNING points, expire`
- get: `SELECT points, expire … WHERE key = $1 AND (expire > $2 OR expire IS NULL)`
- delete: `DELETE … WHERE key = $1`
- cleanup: `DELETE … WHERE expire < $1`. When `clearExpiredByTimeout` is true (the default), this runs every 5 minutes on an unref'd timer and removes rows that expired more than an hour ago.

`expire` holds epoch **milliseconds**. `NULL` means the row never expires.

Migration (`migration.sql`):

```sql
-- Column ORDER matters: the library inserts with positional VALUES ($1,$2,$3) = (key, points, expire).
CREATE TABLE IF NOT EXISTS sign_in_failures (
  key    varchar(255) PRIMARY KEY,      -- '<keyPrefix>:<key>', e.g. 'signin:::1'
  points integer      NOT NULL DEFAULT 0,
  expire bigint                         -- epoch ms; NULL = never expires
);
CREATE INDEX IF NOT EXISTS sign_in_failures_expire_idx ON sign_in_failures (expire);
```

The limiter works with this table (test 2). It covers `get` on a missing key returning `null`, `consume` counting down, `consume` past the limit rejecting with `RateLimiterRes` (remainingPoints 0), `get` afterwards, and `block(key, 60)` followed by `get` returning msBeforeNext of about 60 s.

## 3. Telling an outage from a limit

- **Out of points:** `consume` rejects with an instance of `RateLimiterRes`.
- **Store error:** `consume` and `get` reject with a plain `Error` from pg (`instanceof Error`, not `RateLimiterRes`). With no insurance limiter, the library passes the pg error through unchanged.
  - Unreachable port (test 3, Mac and CI): `Error code=ECONNREFUSED`.
  - **Database stopped mid-run** (`outage.ts`, `docker stop` on the spike container, Mac): the next calls rejected with `Error code=ECONNREFUSED connect ECONNREFUSED 127.0.0.1:39432`. After `docker start`, the calls went back to `RateLimiterRes` with the stored counts intact. Excerpt:
    ```
    7 LIMIT RateLimiterRes
    pool 'error' event (idle client): 57P01 terminating connection due to administrator command
    8 STORE ERROR Error code=ECONNREFUSED connect ECONNREFUSED 127.0.0.1:39432
    ...
    16 LIMIT RateLimiterRes
    ```
- The rule: `if (e instanceof RateLimiterRes) → limit; else → outage` (rethrow, which gives 503 in the prototype). Test 3 shows the route returning 503 when the store is unreachable.

## 4. Login protection: only failures consume points

From `app.ts`, trimmed:

```ts
const limiter = new RateLimiterPostgres({
  storeClient: pool, storeType: 'pool', tableName: 'sign_in_failures', tableCreated: true,
  keyPrefix: 'signin', points: MAX_FAILURES, duration: 15 * 60,
});

app.post('/login', async (req, res, next) => {
  const key = req.ip ?? 'unknown';
  try {
    const state = await limiter.get(key);                        // 1. check first
    if (state !== null && state.consumedPoints >= MAX_FAILURES) {
      res.set('Retry-After', String(Math.ceil(state.msBeforeNext / 1000)));
      return void res.status(429).send('too many attempts');
    }
    const ok = await verifyPassword(req.body);                   // 2. then verify
    if (ok) return void res.status(200).send('signed in');       //    success: nothing consumed
    try {                                                        // 3. failure: consume
      const after = await limiter.consume(key);
      if (after.remainingPoints === 0) await limiter.block(key, BLOCK_SECONDS); // lockout from the Nth failure
    } catch (rej) {
      if (!(rej instanceof RateLimiterRes)) throw rej;           // store error -> outage
    }
    return void res.status(401).send('wrong email or password');
  } catch (err) { next(err); }                                   // outage -> 503 handler
});
```

Test 4 (Mac and CI) checks the following. Five successes write no rows. On address A, three wrong passwords give 401. The fourth attempt gives 429, and so does the right password after it. Address B still gets 401 for a wrong password and 200 for the right one.

## CI run

https://github.com/schraj/sem-1-app/actions/runs/47751713766: **success** (26 s). Both steps passed: the full test with `::`/`::1`, and test 4 forced onto `0.0.0.0` with `127.0.0.2`.

## Gotchas

1. **Column order matters.** The insert is positional (`VALUES ($1,$2,$3)`), so the migration must put the columns in the order `key, points, expire`. Adding columns before them, or reordering them, breaks the limiter at run time, not at start-up.
2. **`tableName` is mandatory.** `_query` calls `this.tableName.toLowerCase()`, and the name also prefixes the prepared statements (`sign_in_failures:rlflx-upsert`). The limiter does not validate the table at start-up when `tableCreated: true`. A missing table first shows up as an error on the first `consume` or `get`.
3. **Off-by-one in the "count" semantics.** The library's wiki example refuses when `consumedPoints > N`, which allows N+1 failures. To refuse from attempt N+1, check `>= N` and call `block()` on the Nth failure. `block` stores points+1 (the row shows `points = 4` for N = 3). Without `block`, the window counts from the *first* failure (fixed window). With `block`, the lockout runs `BLOCK_SECONDS` from the Nth failure. The design should say which one is meant, so that it matches legacy if legacy limits sign-in at all.
4. **A pg pool needs an `'error'` listener.** When the database goes away, idle pooled clients emit `'error'` (57P01) on the Pool. With no listener, **the Node process crashes** (`outage.ts nohandler`: "Unhandled 'error' event"). With a listener, it carries on and recovers. The new application must register `pool.on('error', …)`.
5. **Addresses are stored IPv4-mapped.** On a `::` listener, IPv4 clients appear as `::ffff:a.b.c.d`. Keys, logs and any allow-list will see that form. If the server ever listens on `0.0.0.0` instead, the same client gets a different key (`127.0.0.1`). If we want a stable key, normalise it, for example by stripping `::ffff:`. Stripping still keeps the test's two addresses distinct (`127.0.0.1` vs `::1`).
6. **The `::` listener needs IPv6 on the host.** Both platforms have it today. `listen('::')` fails with EAFNOSUPPORT where IPv6 is disabled, which would need the `0.0.0.0` with `127.0.0.2` fallback (Linux only).
7. `get` and `consume` are separate queries, so two concurrent failures at the limit can both pass `get`. The second `consume` then rejects with `RateLimiterRes`, and the prototype treats that as a normal 401. Each address can get at most one or two extra password checks, which seems acceptable.
8. `pg` returns the `bigint` column `expire` as a string. The library handles this. Our own queries on the table must convert it.
