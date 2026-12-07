# DR-16: The sign-in allowance's key, where the password is checked, and the count after a lock

Status: decided by the owner on #197 (https://github.com/schraj/sem-1-app/issues/197#issuecomment-7489817736); record not reviewed by the operator.
Replaces in part [DR-10](DR-10-sign-in-attempt-limit.md) (the key the failures are counted under, and "attempts on one
account are decided one at a time" as DR-10 built it: by holding the account's row lock through the verification).
DR-10's figures, store, library, proxy rules, refusal and log stay as DR-10 decided. DR-05 is unchanged.

## Decision

Failed sign-ins are counted per client address and typed account address together, not per client address alone. The
password is verified with no database connection held, and the outcome is decided afterwards from the account as it
then stands under its row lock. Once an account's lock has ended, its count of wrong passwords starts again from zero.

## Summary

- **Chosen (the owner, #197 items 5, 6 and 8):** the allowance (DR-10's figures) is kept per pair of client address (IPv6 by /64) and account address as sign-in matches it (trimmed, ASCII lower-cased; stored only as its SHA-256), so one person's failures block only that account's sign-in from that address. The password is verified with no connection held; then the account's row is re-read under its lock (the same locking read for every attempt, unknown and locked accounts included), and a lock that began meanwhile, or a password changed meanwhile, refuses without counting, so the count stays exact. Once the count has reached the maximum and the lock's minutes have passed since the last wrong password (or no time is recorded), the next wrong password counts as the first. A locked account keeps legacy's one message.
- **Costs:** one client address may now try many accounts, each up to the allowance (before: the allowance in all). Guessing on one account is faster: legacy re-locks at each wrong password after a first lock, about 96 guesses a day per account (one per 15 minutes); now five per lock, about 480 a day, and with the per-address total gone they may come from any number of addresses (from one address the account lock, not the allowance, is the binding limit). Keeping an account locked from outside takes five wrong passwords per lock instead of one. `sign_in_limits` holds one row per client address and typed email in a window. S-01.01.05's re-lock becomes an `approved-change` (D-22).
- **Rejected:** keeping the per-address key (DR-10; a shared office address loses sign-in to one person, #182); a way through for the right password on a blocked address (a guesser learns the password by the way through); verifying under the lock (#181: a burst holds every connection).
- **Revisit if** guessing across many accounts, or many guesses on one account, show in the logs, or the owner wants a lock that an attacker cannot extend (Q-04).

## Read first in the briefing

§2 Walkthrough A, the sign-in steps; §3 Glossary: "lockout"; §4 (Q-02, Q-04).

## Appendix A: the alternatives

The owner chose on #197 among the options the answers round put to him (`docs/owner-decisions.md`, items 5, 6 and 8;
#182, #4, #181). No alternatives were written separately: the decision was his.

- **The key (#182).** (a) As DR-10: per client address; staff behind one address share the allowance. (b) Per client
  address and account address together (chosen). (c) Per client address, with the right password let through while
  blocked: a guesser behind the address then learns whether a password is right by whether it gets through, which
  defeats the limit.
- **The password check (#181).** (a) As built: the verification inside the transaction that holds the account's row
  lock; a burst on one account queues on the lock, each attempt holding one of the pool's connections. (b) Verify with
  no connection held, then decide under the lock from the account as it then stands (chosen). (c) A larger pool: moves
  the threshold, not the fault.
- **The count after a lock (#4, Q-02).** (a) As legacy: only a successful sign-in clears it, so one wrong password
  after a lock locks again. (b) Cleared when the lock ends (chosen). (c) Wrong passwords expire after a period. The
  owner also chose no lock notice (#5, Q-03): a locked account keeps the wrong-password message.

## Appendix B: what holds the decision

- **Exact count under concurrent attempts.** Each attempt decides and records its outcome in one transaction that
  holds the account's row lock and reads the count there; the verification's result is applied only if the account
  is not locked at that moment and its stored hash is the one verified. A burst therefore decides at most the
  maximum number of wrong passwords per lock, and a right password decided after the lock began is refused.
  Tests: `test/integration/sign-in.test.ts` ("[A3] a burst of simultaneous wrong passwords …", three tests),
  `test/unit/sign-in-verifications.test.ts` ("[A3] a lock that began while the password was verified refuses the
  right password, and counts nothing", "[A3] a password changed while the old one was verified refuses the attempt
  and counts nothing").
- **No connection held while verifying.** `test/integration/sign-in-connections.test.ts` instruments the verification
  and reads the pool's checked-out connections at each call; it failed on the code before this decision (one
  connection held) and passes after (none).
- **The key.** `test/integration/sign-in-limit.test.ts` ("[A4] [QR-14] one account's used-up allowance does not refuse
  another account's sign-in from the same client address", and the same allowance for the address in another case or
  with spaces); `test/unit/sign-in-rules.test.ts` ("[A4] the key an allowance is counted under (DR-16)").
- **The row lock, deterministically.** `test/integration/sign-in-row-lock.test.ts`: a second connection holds the
  account's row while an attempt waits at it, then changes the count or locks the account; a wrong password counts
  from what the holder left, and the right password is refused once the holder locked the account. Both fail in every
  run without the row lock. The same file races twelve simultaneous attempts with a lock that has just ended: the
  count ends at exactly the maximum, with or without the right password among them; both fail when the count is
  taken from the first read.
- **The same round trips for every attempt (A2).** `test/unit/sign-in-verifications.test.ts` ("[A2] [A3] makes the
  same locking read for every attempt that reaches the transaction, unknown and locked accounts included").
- **The count after a lock.** `test/integration/sign-in.test.ts` ("[A3] [S-01.01.05] the count starts again from zero
  when the lock ends …", "… the fifth wrong password locks again …", and a count at the maximum with no time recorded).
- **Not shown on a browser:** the parity suite cannot wait out a 15-minute lock, and its sign-in limit is raised for
  E2E (DR-10), so neither change is visible to a spec; S-01.01.04, S-01.01.05 and S-01.01.06's specs run unchanged on
  both applications.

## Change log

- Created by the answers round (ledger sem1-6x6), from the owner's answers on #197; design-change entry 16.
- Review of PR #204 (schraj-agentic-reviewer, review 6227204450): the same locking read for every attempt; the
  row-lock and lock-end race tests; the guessing-rate cost of D-22 and the table's growth stated in the summary.
