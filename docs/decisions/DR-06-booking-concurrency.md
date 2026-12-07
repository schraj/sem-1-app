# DR-06: Booking integrity under concurrent requests

Status: approved by the operator on PR #141 (review of 2026-12-07T06:44:03Z). The capacity condition quoted in the
summary changed after approval (the owner on #197): see the change log and `docs/differences.md` D-23.

Chosen alternative: b.

## Decision

A booking is made in one PostgreSQL transaction, through these steps:
1. Lock the seminar's row.
2. Check the closing time.
3. Check for a duplicate.
4. Check the capacity.
5. Insert the booking.

A partial unique index also lets the database itself refuse a second active booking by the same person on the same seminar.

## Summary

- **Chosen:** `SELECT … FOR UPDATE` on the seminar serialises its bookings. Under the lock, with "now" read after the lock is granted, the rules run in legacy's order: closed, duplicate, full (refuse only when active bookings already exceed capacity, B-09 kept). A unique violation maps to the duplicate message. The lock wait is limited to 5 s, after which the error page is shown.
- **Double submissions:** two submissions of one booking queue on the lock; the first books, the second gets the duplicate message.
- **Costs:** one transaction helper for every multi-statement write. The class of the two-session fix (B-10) is open (#137).
- **Rejected:** (a) as legacy leaves two places for one person; (c) SERIALIZABLE with retry cannot cover library writes and can run out of retries; (d) one conditional statement answers "full" to a member who already has a place.
- **Revisit if** bookings for one seminar become frequent enough to queue.

## Read first in the briefing

§1 "Life of each record" (booking); §2 Walkthrough A, the booking steps; §3 Glossary: "capacity", "places left".

## Appendix A: the alternatives

Each alternative was written by a separate subagent that saw none of the others. They are reproduced as written; where the record's decision differs from the alternative's text, the decision and Appendix C govern.

### DR-06 alternative a: As legacy (check, then insert, in separate statements, no constraint)

#### What it is
- The booking handler (Node, TypeScript) runs three separate statements on the PostgreSQL pool (`pg` / the project's
  query layer), each in its own implicit autocommit transaction, in legacy's order (S-03.01.08, S-03.01.09):
  1. `SELECT 1 FROM bookings WHERE seminar_id = $1 AND account_id = $2 AND cancelled_at IS NULL` -> if a row,
     "You already have a place on this seminar."
  2. `SELECT count(*) FROM bookings WHERE seminar_id = $1 AND cancelled_at IS NULL` -> if count > capacity,
     "Sorry, this seminar is full." (legacy's `>` kept, B-09).
  3. `INSERT INTO bookings (...)`, then send the confirmation mail.
- No unique index, no partial index, no row lock, no explicit transaction, no advisory lock. The table carries only
  primary key and foreign keys, as legacy's `signups` table does (`setup/schema.sql:29-37@cd6344d`, quoted in B-10).
- Nothing else runs anywhere: no queue, no retry, no extra library.

#### How it meets the requirements
- Serves S-03.01.08 and S-03.01.09 for requests that arrive one after another: same messages, same order
  (duplicate before capacity), cancelled bookings not counted, capacity + 1 accepted.
- Matches S-03.01.12 AC2 and AC3 as legacy has them: two sessions of one account at once can both book; two people can
  both take the last place.
- **Fails QR-09** (at most one active booking per member per seminar, whatever the timing) and **fails QR-10**
  (never more than capacity + 1 places under concurrency). Both are written as fixes under the defects rule (B-10:
  two active bookings, two mails and two cancel links for one person is corrupted data). Choosing this alternative
  means either reopening QR-09/QR-10 and B-10 with the owner (a `req:question`), or not meeting two quality
  requirements, which the brief reports as "not met".
- **Strains S-03.01.12 AC1** (observed: a double-click in one browser session gives one booking and duplicate
  messages). In legacy that comes from PHP's session file lock serialising requests of one session, plus SQLite's
  single writer; neither exists here. A Node server with a cookie session store does not serialise one session's
  requests and the PostgreSQL pool runs them in parallel, so a double-click can give two bookings and two mails, a
  difference legacy does not show. Keeping AC1 would need a per-session lock, which is extra machinery this
  alternative is meant to avoid.
- Neutral for the parity suite: parity specs cannot time requests precisely enough to show the race on either side,
  so sequential specs pass identically.

#### Costs
- Build: the smallest of any option; three queries, about 20 lines. Nothing to learn.
- Run: three round trips per booking; negligible at this size.
- Test: sequential unit/integration tests only. The QR-09/QR-10 concurrency tests would fail (or would have to be
  written to pin the race, which is unreliable). No added CI time.
- Newcomer: reads naturally; but the absence of a constraint is invisible and a newcomer has no warning that the
  rule depends on timing.

#### Risks, and what shows each early
- Duplicate active bookings for one person (two mails, two cancel links; counts and "left" figures off by one).
  Shown early by the QR-09 integration test (`Promise.all` of two bookings for one member) and by a query for
  `(seminar_id, account_id)` pairs with more than one active row.
- Overbooking beyond capacity + 1 when people book the last place together; more likely than in legacy, because
  PostgreSQL with a pool really runs requests in parallel where SQLite serialised writes. Shown by the QR-10 test.
- Double-click producing two bookings (S-03.01.12 AC1 regression). Shown by an E2E spec that submits the form twice
  without waiting.
- Review/audit risk: the design audit and reviewers would mark QR-09/QR-10 as not met; the differences file would
  need a regression entry for AC1.

#### Cost of reversing it later
- Low in code, moderate in data: add a partial unique index `(seminar_id, account_id) WHERE cancelled_at IS NULL`
  and wrap the capacity check and insert in one transaction with a lock (e.g. `SELECT ... FOR UPDATE` on the seminar
  row) and map the unique violation to the duplicate message. A migration adding the index fails if duplicates already
  exist, so any accumulated duplicate rows must first be found and resolved (which booking survives, which cancel link
  still works), a data decision for the owner. Tests: add the two concurrency tests; parity specs unchanged.

### DR-06 alternative b: Seminar row lock in one transaction, plus a partial unique index

#### What it is
- **Booking is one PostgreSQL transaction** (default READ COMMITTED), in one server-side function used by the booking
  route only, through the project's ordinary PostgreSQL client (`pg` / node-postgres, or whatever data layer the data
  access decision names; it needs only `BEGIN`, plain SQL and `COMMIT`):
  1. `SELECT … FROM seminars WHERE id = $1 FOR UPDATE` - every booking for one seminar now waits its turn; no row means
     "unknown seminar" (S-03.01.02, also covers a seminar removed meanwhile, S-04.02.02).
  2. The closing rule against the current instant (S-03.01.05/06, QR-01).
  3. Duplicate check: an active (not cancelled) booking for this account and seminar → 'You already have a place on
     this seminar.' (S-03.01.08).
  4. Capacity: `count(*)` of active bookings; refuse with 'Sorry, this seminar is full.' only when it already
     **exceeds** capacity (legacy's capacity + 1 rule kept, S-03.01.09, B-09). Waiting-list branch as legacy (S-03.01.10).
  5. `INSERT` the booking (name as at that moment, trimmed/cut note, time; QR-02, QR-04), `COMMIT`.
  Because READ COMMITTED takes a fresh snapshot per statement, steps 3-4 run after the lock is granted and see every
  booking committed by the previous holder of the lock.
- **Partial unique index** in the schema migration: `CREATE UNIQUE INDEX bookings_one_active ON bookings (seminar_id,
  account_id) WHERE cancelled_at IS NULL`. The database itself refuses a second active booking even if a future code
  path skips the lock. A unique-violation (SQLSTATE `23505`) on that index is mapped to the same duplicate message.
- **Mail after commit**, outside the transaction: the confirmation is sent only for a committed booking; a send failure
  is logged and the booking stands (QR-06, QR-08, S-03.02.04). A refused or rolled-back attempt sends nothing.
- `SET LOCAL lock_timeout` (a few seconds, figure set in this record) so a stuck holder gives an error page (QR-07)
  rather than an endless wait. Cancelling (S-03.03.x) is a single `UPDATE … SET cancelled_at = now() WHERE id = $1 AND
  cancelled_at IS NULL`; it needs no lock and frees the index slot, so re-booking works (S-03.03.05).

#### How it meets the requirements
- **QR-09 / B-10 / S-03.01.12**: two sessions of one account submitting at once → one booking, one mail; the other
  gets the duplicate message. Held twice (lock + index). Differs from legacy's observed two bookings: a `legacy-bug`
  difference (needs the legacy pin spec of R-150's behaviour beside the new-behaviour spec).
- **QR-10**: different members racing for the last place are serialized per seminar, so never more than capacity + 1.
- **S-03.01.08** order kept: duplicate before capacity, both after the lock. Double-click in one session (legacy:
  handled one after another, duplicate message) gives the same visible result.
- **QR-03/QR-04**: cancelled bookings stay stored (the index is partial, so history rows are unaffected).
- Bookings on different seminars do not wait on each other; at this application's size contention is negligible.

#### Costs
- **Build**: ~40 lines of SQL/TypeScript in one function, one migration line, one error mapping. No new dependency.
- **Run**: nothing beyond PostgreSQL; a row lock held for a few milliseconds per booking.
- **Test**: integration tests against a real PostgreSQL (Docker locally, a service container in CI): fire N
  concurrent bookings on separate pool connections (`Promise.all`) for one member (expect 1 row, 1 mail in the catcher)
  and for N members on the last place (expect capacity + 1). Plus one test inserting directly to prove the index
  refuses a second active row. Seconds of CI time. Parity: the same-moment cases are hard to make deterministic through
  a browser on legacy, so the legacy pin is a best-effort parallel-sessions spec; the guarantee lives in integration tests.
- **Learn**: `FOR UPDATE` and partial unique indexes are standard PostgreSQL; a newcomer needs one comment explaining
  why the lock is on the seminar row and why the count comes after it.

#### Risks (and what shows them early)
- **Someone adds a second booking path** (or reorders the steps) without the lock → capacity race returns (index still
  stops duplicates). Early sign: the concurrent-last-place integration test fails; a statement in the design says all
  booking inserts go through this function.
- **Running under REPEATABLE READ/SERIALIZABLE by accident** → the count uses the pre-lock snapshot (or raises
  serialization errors). Early sign: same test; pin the isolation level explicitly in the function.
- **Unique violation surfacing as an error page** if the `23505` mapping is missed. Early sign: the index-only test.
- **Lock waits under a slow mail relay** - avoided by sending mail after commit; a test with a stalled relay shows it.
- **Clock read**: "now" for the closing rule must be taken after the lock, else a request that waited past 17:00 books.
  Early sign: a unit test with an injected clock.

#### Cost of reversing it later
Low. The logic is in one function and one migration. Moving to another scheme (e.g. SERIALIZABLE with retry, or a
counter column) changes that function and its tests; dropping the index is one new migration. No API, page, or data
shape outside the bookings table depends on it.

### DR-06 alternative c: SERIALIZABLE transactions with retry, plus a partial unique index

#### What it is
- **Schema (PostgreSQL):** one migration adds `CREATE UNIQUE INDEX booking_one_active ON booking (seminar_id, account_id) WHERE cancelled_at IS NULL`. Cancelled rows stay (QR-03) and do not count, so re-booking after a cancel works (S-03.01.08).
- **Booking transaction:** the server runs the whole booking decision in one transaction at `ISOLATION LEVEL SERIALIZABLE`, in the order legacy uses: (1) does this account hold an active booking on this seminar? -> "You already have a place on this seminar."; (2) count active bookings; if count > capacity -> "Sorry, this seminar is full." (legacy rule kept, capacity + 1 places, B-09); (3) insert the booking with the name as it is now, the trimmed/cut note, the time (QR-04).
- **Retry:** one shared helper, `inSerializableTransaction(fn)`, wraps every write transaction. On SQLSTATE `40001` (serialization_failure) or `40P01` (deadlock) it rolls back and re-runs `fn` from the start, at most 5 attempts with a short random back-off (retry loop via the maintained `p-retry` package; the error test is ours). After the last attempt the error travels to the ordinary error page (QR-07) and is logged (QR-08).
- **Unique violation:** a `23505` on `booking_one_active` (possible if a writer ever runs outside the helper, or PostgreSQL reports the conflict that way) is mapped to the duplicate message, not an error.
- **Side effects after commit:** the confirmation mail is sent only after the transaction has committed, outside the retried function, so a retry never sends a mail twice and a mail failure never undoes a booking (QR-06).
- **Cancel:** a single `UPDATE booking SET cancelled_at = now() WHERE id = $1 AND cancelled_at IS NULL` run through the same helper (same problem, same way), so a cancel racing a booking on that seminar is serialized with it.
- Data access stays with whatever driver/query layer the design picks (node-postgres `pg` assumed); the helper only needs `BEGIN ISOLATION LEVEL SERIALIZABLE` / `COMMIT` / `ROLLBACK` on one pooled client.

#### How it meets the requirements
- **QR-09 / B-10 (one active place):** held twice: by the unique index at the database (whatever the code path) and by serializable checking. Two sessions of one account booking at once: one commits; the other fails with 40001/23505, retries, sees the booking and gets the duplicate message; one booking, one mail.
- **QR-10 / B-10 (capacity + 1 at the same moment):** two transactions that each count "4 of capacity 4" and insert form a write-skew; PostgreSQL's serializable snapshot isolation aborts one with 40001; on retry it counts 5 and refuses "full". No count is kept in a separate column, so nothing can drift.
- **S-03.01.08, S-03.01.09, S-03.01.11:** order and wording of the checks kept; the confirmation still answers the POST itself, so a reload re-submits and gets the duplicate message.
- **S-03.01.12:** a double-click gives one booking and duplicate messages, as legacy shows (legacy reaches it by session locking, the new one by the database). The two-session case changes: that is the B-10 fix and is listed as a difference (`legacy-bug`, legacy pin + new spec), per the defects rule (it corrupts data: two places for one person; overbooking).
- **QR-05/QR-23:** no new dependency beyond PostgreSQL; health unaffected.
- Strain: **QR-07** gains one more route to the error page (retries exhausted); in a seminar app with tens of members this should not happen, but it is a user-visible failure mode legacy does not have.

#### Costs
- **Build:** one migration line; a helper of ~30 lines plus `p-retry`; the booking function written as a pure "decide inside a transaction" function. Under a day with tests.
- **Run:** negligible. SSI keeps predicate locks in memory; on tables this small PostgreSQL often locks the whole relation, causing extra (harmless, retried) aborts only when two bookings land within milliseconds.
- **Test:** integration tests against a real PostgreSQL (Docker locally, a service container in CI; seconds): (a) N concurrent bookings by different members for the last place, assert active bookings never exceed capacity + 1 (QR-10); (b) concurrent bookings by one account, assert one booking and one mail in the catcher (QR-09); (c) a deterministic test that interleaves two clients by hand (both read, then both insert) to force a 40001 and prove the retry and the final message; (d) a unit test that the helper gives up after the limit and re-throws non-retryable errors; (e) an index test that a direct second active insert fails with 23505. Parity: the double-click spec runs on both; the two-session spec is the `legacy-bug` pair. No new CI job.
- **Learn:** a newcomer must understand: write transactions go through the helper; the function passed to it may run more than once, so it must not send mail, log success or touch anything outside the database; SERIALIZABLE protects only against other SERIALIZABLE transactions. One page in the conventions plus a lint rule (no `BEGIN`/`.transaction(` outside the helper) carries this.

#### Risks and early signs
- **Side effect inside the retried function** (mail sent twice). Shows in test (b) as two mails; lint/review of the helper's callers.
- **A writer outside the helper or at a weaker level** (a later feature, or bookings inserted by hand in the database during administration) escapes the capacity check; the unique index still holds QR-09. Shows: lint rule; audit of every `INSERT INTO booking`.
- **Retries exhausted under real contention** (a popular seminar opened to everyone at once). Shows: a load test of 50 simultaneous bookings in the integration suite; the logged retry count (QR-08 line per error).
- **Flaky concurrency tests** (timing-dependent overlap). Shows: test (c) is deterministic; (a)/(b) assert only invariants that hold whatever the interleaving, never that a conflict occurred.
- **Admin changes capacity during a booking** (DB administration): under SSI a serializable booking that read the old capacity conflicts only if the admin also uses SERIALIZABLE; outcome is at most one booking against the old capacity, as legacy. Recorded, not tested.

#### Cost of reversing it later
Low. The isolation level and retry live in one helper and the booking rule in one function; moving to row locks (`SELECT ... FOR UPDATE` on the seminar) or a conditional insert changes those two places and the deterministic test (c); the behavioural tests (a), (b) and the parity specs stay as they are. Dropping the unique index is a new migration; keeping it costs nothing under any alternative.

### DR-06 alternative d: one conditional INSERT … SELECT, plus a partial unique index

#### What it is
- **Schema (PostgreSQL migration):** `bookings(id, seminar_id, account_id, name_at_booking, dietary, booked_at, cancelled_at NULL, cancel_token)`
  with `CREATE UNIQUE INDEX bookings_one_active ON bookings (seminar_id, account_id) WHERE cancelled_at IS NULL`.
  "Active" means `cancelled_at IS NULL`, the same definition everywhere (list, booking, cancel).
- **The booking is one SQL statement**, written as raw parameterised SQL through the database client the design picks
  (`pg` / node-postgres directly, or the `sql` template of a query builder). It uses CTEs so it returns both the result and the reason:
  ```sql
  WITH s AS (SELECT se.id, se.capacity,
               (SELECT count(*) FROM bookings b WHERE b.seminar_id = se.id AND b.cancelled_at IS NULL) AS taken,
               EXISTS (SELECT 1 FROM bookings b WHERE b.seminar_id = se.id AND b.account_id = $2
                       AND b.cancelled_at IS NULL) AS dup
             FROM seminars se WHERE se.id = $1),
  ins AS (INSERT INTO bookings (seminar_id, account_id, name_at_booking, dietary, booked_at, cancel_token)
          SELECT s.id, a.id, a.name, $3, now(), $4 FROM s, accounts a
          WHERE a.id = $2 AND NOT s.dup AND s.taken <= s.capacity      -- legacy rule: refuse only when taken > capacity
          ON CONFLICT (seminar_id, account_id) WHERE cancelled_at IS NULL DO NOTHING
          RETURNING id)
  SELECT s.dup, s.taken, s.capacity, (SELECT id FROM ins) AS booking_id FROM s;
  ```
- **Isolation:** the statement runs alone in a transaction at `SERIALIZABLE`. A plain single statement at PostgreSQL's
  default READ COMMITTED is *not* atomic for the count: two concurrent statements both read the same snapshot count and
  both insert. SERIALIZABLE (SSI) makes one of them fail with SQLSTATE 40001; the server code re-runs the statement in a
  fresh transaction, at most 3 times, after which it answers with a generic error page. On re-run the committed
  booking is visible, so the loser gets "full" or "duplicate" — the legacy messages.
- **Reason mapping in the route:** no seminar → list (as legacy); `dup` → 'You already have a place on this seminar.';
  `booking_id` null and not dup → 'Sorry, this seminar is full.'; otherwise the confirmation, then the mail. The duplicate
  check therefore precedes the capacity check (S-03.01.08). The closing-time check (S-03.01.05/06) is done in
  the route before the statement; it depends on the clock, not on other requests.
- **Mail** is sent after commit, only when `booking_id` is returned, so one booking yields one mail.

#### How it meets the requirements
- **QR-09 / B-10 (same person):** guaranteed twice: by the `dup` test inside the statement and, whatever the isolation, by
  the partial unique index (ON CONFLICT DO NOTHING → no row → duplicate message). One booking, one mail.
- **QR-10 (capacity at the same moment):** the legacy rule `taken <= capacity` (S-03.01.09, B-09 kept) is applied inside the
  statement; SERIALIZABLE + re-run stops concurrent bookings by different people from exceeding capacity + 1.
- **S-03.01.08:** a cancelled booking does not count (index and count both filter `cancelled_at IS NULL`); reloading the
  confirmation re-submits and gets the duplicate message. **S-03.01.11:** name taken from the account in the same statement.
- **S-03.01.07:** the note is trimmed/cut in the route before the statement; on refusal nothing is stored.
- **S-03.01.12:** its observed legacy race is the defect fixed (QR-09/QR-10); a `legacy-bug` difference, not parity.
- **S-03.01.10 / Q-09:** no waiting list; nothing in the statement depends on the setting.
- Cancellation (S-03.03.x) is a single `UPDATE … SET cancelled_at = now() WHERE cancel_token = $1 AND cancelled_at IS NULL`;
  it frees the place and the index slot at once.

#### Costs
- **Build:** one migration line for the index, one ~20-line SQL statement, a small re-run loop on 40001 (≈15 lines,
  or a maintained retry helper if the design already has one). No extra tables, locks or services.
- **Run:** negligible at this volume; SSI keeps predicate locks on the bookings index, so rare false-positive
  40001s on unrelated seminars are possible and absorbed by the re-run.
- **Test:** integration tests against real PostgreSQL (Docker locally, service container in CI, seconds): N parallel
  bookings on separate pool connections for one account (expect 1 booking, 1 mail) and for different accounts on a seminar
  with `taken = capacity` (expect exactly 1 accepted). Plus unit-level cases for each reason. No parity spec can show the
  race on legacy reliably beyond R-150; QR-09/10 are integration-tested on the new side only.
- **Learn:** a newcomer must understand why the statement needs SERIALIZABLE and the re-run; the SQL needs a comment
  saying so, and why `<=` (legacy off-by-one kept).

#### Risks and early signals
- **Someone "simplifies" away SERIALIZABLE** (or a query builder drops it) → overbooking returns silently. Signal: the
  concurrent-capacity integration test; its bite check is to run the statement at READ COMMITTED and see it fail.
- **The concurrency test does not bite reliably** (requests serialise by chance). Signal: the READ COMMITTED bite run
  passes; mitigate with 20+ parallel attempts and a connection pool at least that large.
- **Re-run exhausted under load** → generic error instead of a legacy message. Signal: a logged 40001 count (QR-08 line).
- **The one statement grows** (new rules pushed into SQL) and becomes hard to read. Signal: review of the booking query.
- **ON CONFLICT target must match the partial index predicate exactly**; a mismatch is a runtime error. Signal: first
  integration test.

#### Cost of reversing it later
Low. The index stays useful under any other approach. Replacing the statement with, for example, a row lock on the
seminar plus separate checks touches one repository function, its re-run wrapper and the reason mapping; routes, pages,
mail and specs are unchanged, and the concurrency integration tests carry over as they are.

## Appendix B: the attack

Written by a subagent that wrote none of the alternatives; it names the requirements it tested each against.

### Attack on DR-06 alternatives (booking integrity under concurrent requests)

Read against: `requirements/requirements.md` (S-03.01.02/05/08/09/10/11/12, S-03.03.02/05/06, S-04.02.02, S-04.03.11,
B-08, B-09, B-10, Q-09), `docs/quality-requirements.md` (QR-02..QR-10), the brief's constraints and the brief's
difference kinds (CLAUDE.md "Legacy defects"). The attacker wrote none of the alternatives.

#### Findings that hit every alternative that fixes B-10 (b, c, d)

- **X1 (serious; B-10, S-03.01.12 AC2, difference kinds).** b, c and d all list the two-session fix as `legacy-bug`,
  which needs a legacy-side spec that *passes on legacy* and pins what legacy does. R-150 got two bookings from six
  parallel sessions: the race is timing-dependent, so a pin spec will sometimes see one booking. With no retries
  allowed, a flaky pin "counts as unresolved". b calls its pin "best effort", d says no parity spec can show it
  reliably (then still calls it `legacy-bug`), c does not address it. None counts the work (or the change of kind to
  `one-side-only`/`unobservable-fix` with its reviewer step) this forces.
- **X2 (serious; S-03.01.12 AC1).** Legacy's double-click result is deterministic: PHP's session lock runs the first
  submission first, so the response the browser keeps (the second) is always 'You already have a place on this
  seminar.'. Under b, c and d the two requests of one session run in parallel; which one wins the lock / commits first
  is not ordered by arrival, so the browser shows either 'Thank you, your place is booked…' or the duplicate message.
  One booking and one mail hold, but the visible outcome varies, and a parity spec of AC1 would be flaky. Each
  alternative claims AC1 is kept "as legacy shows"; none says the page shown can differ.
- **X3 (minor; S-04.02.02).** b relies on "no seminar row = removed meanwhile", and a keeps foreign keys "as legacy".
  With an enforced FK from bookings to seminars, an administrator can no longer remove a seminar that has bookings,
  which S-04.02.02 says legacy allows (bookings stay, links answer "not found"). Belongs to the schema decision, but no
  alternative notices it.

#### a: As legacy (check, then insert, no constraint)

- **a1 (fatal; QR-09, QR-10, B-10).** Cannot meet two quality requirements written as fixes under the defects rule
  (two active bookings for one person is corrupted data). The alternative says so itself; reopening B-10 is not open
  to the design under the defects rule.
- **a2 (serious; S-03.01.12 AC1).** Correctly noted: without PHP's session lock a double-click can create two bookings
  and two mails, a regression legacy does not show. Avoiding it needs a per-session lock the alternative excludes.
- **a3 (minor; QR-10).** Claim "capacity + 1 accepted" holds only sequentially; with a pool the overbooking window is
  wider than under SQLite's single writer. Claim "parity specs cannot show the race on either side" is too strong for
  AC1 (a double-click spec is easy to write) and is what exposes a2.
- **a4 (minor).** Reversal cost understated only slightly: it names the data clean-up; correct that `CREATE UNIQUE
  INDEX` fails while duplicates exist.

#### b: Seminar row lock (`FOR UPDATE`) in one READ COMMITTED transaction, plus partial unique index

- **Semantics check: correct.** At READ COMMITTED each statement takes a new snapshot, so the duplicate check and the
  count issued after `FOR UPDATE` is granted see everything the previous lock holder committed (row locks release at
  commit). `FOR UPDATE` also returns the latest seminar row version, so a capacity changed by SQL meanwhile is used.
  Holds QR-09 (lock + index) and QR-10 (S-03.01.09's `>` kept, B-09).
- **b1 (serious; QR-07, QR-09/10).** Every early return (unknown seminar, closed, duplicate, full) happens with the
  transaction open and the seminar row locked. If any path releases the pooled client without `COMMIT`/`ROLLBACK`, the
  lock stays on a pooled connection and every later booking for that seminar waits for `lock_timeout` and gets an
  error page. Needs a transaction wrapper; not counted ("~40 lines, one function").
- **b2 (minor; S-03.01.05, QR-04).** "Read now after the lock" is right, but PostgreSQL `now()` is the transaction
  start, i.e. before the lock wait; if the closing check or `booked_at` use SQL `now()` the rule is checked against
  the wrong instant. Must name the clock source.
- **b3 (minor).** `lock_timeout` "figure set in this record" but no figure is given. `FOR NO KEY UPDATE` would suffice
  and not block FK checks; harmless here since only bookings take those.
- **b4 (minor; S-03.01.10, Q-09).** "Waiting-list branch as legacy" is undefined: legacy's branch is a crash (B-12).
- **b5 (minor).** Holds only while every booking insert goes through the function; it names this and its test.

#### c: SERIALIZABLE with retry on every write transaction, plus partial unique index

- **Semantics check: correct.** Count-then-insert by two serializable transactions is write skew; SSI aborts one with
  40001 and the retry counts again (QR-10). Same-member race: since PostgreSQL 9.6 a unique violation on a key the
  transaction had checked for is reported as 40001, so the retry reaches the duplicate message (QR-09, S-03.01.08).
- **c1 (serious; "same problem the same way", economy, DR-05/DR-10 interaction).** "Every write transaction" goes
  through the helper, and a lint rule forbids other `BEGIN`s. Session storage, sign-in failure counters (S-01.01.04)
  and a PostgreSQL rate-limit store (QR-14) are written by libraries that issue their own SQL at READ COMMITTED; the
  lint cannot see them, so the convention is untrue as written, and SSI protects only against other serializable
  transactions. Making all writes retryable functions is extra work beyond what QR-09/10 need.
- **c2 (serious; QR-07).** Without an index on `bookings(seminar_id)` the count's scan takes a relation-level predicate
  lock, so bookings on *different* seminars abort each other. With 5 attempts, its own 50-simultaneous load test can
  exhaust retries and show error pages where legacy would book or say "full". Not counted.
- **c3 (minor).** "A cancel racing a booking is serialized with it" is overstated: cancel updates by id and reads
  nothing the booking writes, so there is no cycle and no abort (outcome still safe: a stale count only refuses).
- **c4 (minor; economy).** `p-retry` (ESM-only from v5; needs `shouldRetry` to stop on non-40001 errors) for a loop of
  ~10 lines is a dependency to justify; acceptable under "use the maintained library", but the error test is still
  hand-written.

#### d: One conditional `INSERT … SELECT` (CTEs) at SERIALIZABLE with re-run, plus partial unique index

- **Semantics check.** d is right that a single `INSERT … SELECT … WHERE count <= capacity` at READ COMMITTED is not
  atomic (both statements count from their own snapshot and both insert); the decision list's one-line description of
  d implied otherwise. Under SERIALIZABLE it is equivalent to c with the logic in SQL. `ON CONFLICT (seminar_id,
  account_id) WHERE cancelled_at IS NULL DO NOTHING` is valid inference against the partial index.
- **d1 (serious; S-03.01.08, QR-09).** Its own reason mapping contradicts its claim. At READ COMMITTED the same-member
  race gives `dup = false` (snapshot) and `ON CONFLICT DO NOTHING` returns no row, so the mapping "booking_id null and
  not dup → full" answers 'Sorry, this seminar is full.' to a member who has a place. Only SERIALIZABLE (where
  DO NOTHING against an invisible concurrent row raises 40001) gives the duplicate message. "Whatever the isolation,
  ... → duplicate message" is false; the bite check it proposes (run at READ COMMITTED) would show the wrong message.
- **d2 (serious; S-04.03.11, QR-07).** If the account was removed while signed in, the join to `accounts` yields no
  row, dup is false, and the member is told the seminar is full. Legacy fails (empty page); the new rule is an error
  page (QR-07). A false "full" is a wrong outcome no other alternative produces.
- **d3 (serious; test reliability, QR-10).** It mitigates weak bites with "20+ parallel attempts" but caps re-runs at 3;
  under SSI on a hot index that load can exhaust re-runs, so the test sees error pages and fails intermittently. Not
  counted.
- **d4 (minor; DR-01, S-03.03.06, B-08).** Presupposes a `cancel_token` column and cancel by token, which is DR-01's
  decision (and if DR-01 stores only a hash, `WHERE cancel_token = $1` is wrong). Out of scope here.
- **d5 (minor; maintainability).** A CTE with a data-modifying `ins`, a correlated count and a reason row, plus a
  required isolation level and re-run, is the hardest of the four for a newcomer to change safely; it names this.

#### Worst finding per alternative

- a: fatal: cannot meet QR-09 and QR-10 (B-10 fix under the defects rule), and regresses S-03.01.12 AC1.
- b: serious: an early return without ending the transaction leaves the seminar row locked on a pooled connection (b1); plus X1/X2.
- c: serious: "every write through the SERIALIZABLE helper" is unenforceable over library-issued writes and invites retry exhaustion across seminars (c1, c2); plus X1/X2.
- d: serious: its reason mapping answers "full" to a member who already has a place (or whose account was removed) unless SERIALIZABLE holds (d1, d2); plus X1/X2.

## Appendix C: how the attack's findings on the chosen alternative are handled

- **X1 B-10 pin is a race: adopted.** The fix is classed `unobservable-fix`, citing the check-then-insert lines in legacy's
  booking page, and needs the reviewer's agreement. R-150 showed it once, but no spec can show it reliably without retries.
  If the reviewer rejects that class, a `question` item goes to the operator.
- **X2 double-click order: adopted.** Lock waiters are granted in arrival order. The parity spec double-submits with a
  gap and expects legacy's page (the duplicate message). The integration test asserts one booking and one mail whatever
  the order.
- **X3 foreign keys: adopted in DR-03** (none).
- **b1 early return with the lock held: adopted.** Every exit goes through the one `withTransaction` helper, which ends
  the transaction in `finally`. A test makes a rule throw and then books again on the same seminar.
- **b2 clock source: adopted.** "Now" comes from the application clock (DR-09), read after the lock is granted, and is
  written as the booking time. SQL `now()` is not used.
- **b3 lock timeout figure: adopted.** It is 5 s.
- **b4 waiting-list branch: adopted.** With `waitlist_enabled` = "1" and the seminar over capacity, the transaction is
  rolled back and the error page is shown (QR-07), as legacy fails (S-04.01.05).

## Change log

- Created in the design pull request.
- After approval: status line updated to record the operator's approval.
- After approval (answers round, the owner on #197 item 7, https://github.com/schraj/sem-1-app/issues/197#issuecomment-7489817736):
  the capacity condition this record quotes from legacy ("refuse only when active bookings already exceed capacity,
  B-09 kept" in the summary; "over capacity" in Appendix C, b4) no longer holds: the booking is refused once the active
  bookings have reached the capacity (`docs/system-design.md` A10, `docs/differences.md` D-23, entry 17 of
  `docs/design-changes.md`). The decision itself (the lock, the order of the checks, the index, the lock wait) is
  unchanged, so no new record replaces this one; the summary is left as approved.
