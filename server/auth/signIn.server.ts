// Signing in (F-01.01): legacy's rule (login.php at cd6344d) with the defects the design fixes and the owner's changes
// (A2-A4; DR-10, DR-16).
import { config } from "../config/config.server";
import { phpTrim } from "../text.server";
import { accountForSignIn, lockAccount, recordSignIn, recordWrongPassword, type SignInAccount } from "../db/accounts.server";
import { withTransaction } from "../db/pool.server";
import { now, secondsSince } from "../time/time.server";
import { giveAttemptBack, takeAttempt } from "./addressLimit.server";
import { verifyAgainstStandIn, verifyPassword } from "./password.server";

/** The typed address as legacy reads it: trimmed, and its ASCII letters lower-cased (PHP's strtolower). */
export function normaliseEmail(typed: string): string {
  return phpTrim(typed).replace(/[A-Z]/g, (c) => c.toLowerCase());
}

export type SignInResult = { ok: true; accountId: number; name: string } | { ok: false; email: string };

type LockFields = Pick<SignInAccount, "failed_logins" | "last_failed">;
type LockFigures = { maxLoginAttempts: number; lockoutMinutes: number };

/**
 * Whether the account is locked now (A3): its count has reached the maximum and fewer than the lock's minutes have
 * passed since its last wrong password.
 */
export function isLocked(account: LockFields, figures: LockFigures): boolean {
  return (
    account.failed_logins >= figures.maxLoginAttempts &&
    account.last_failed !== null &&
    secondsSince(account.last_failed) < figures.lockoutMinutes * 60
  );
}

/**
 * The count a wrong password now adds one to (A3, DR-16): zero once a lock has ended, that is when the stored count
 * has reached the maximum and the account is not locked (the lock's minutes have passed since the last wrong
 * password, or no time is recorded); otherwise the stored count.
 */
export function countSoFar(account: LockFields, figures: LockFigures): number {
  return account.failed_logins >= figures.maxLoginAttempts && !isLocked(account, figures) ? 0 : account.failed_logins;
}

/**
 * One sign-in attempt from a client address. The account is read and the password verified with no database
 * connection held; then, in one short transaction, the account is read again under its row lock and the outcome
 * decided and recorded from what it holds then, so that attempts on one account are decided one at a time (A3, DR-16).
 */
export async function signIn(attempt: { email: string; password: string; clientAddress: string }): Promise<SignInResult> {
  const email = normaliseEmail(attempt.email);
  const refused: SignInResult = { ok: false, email };
  if (!(await takeAttempt(attempt.clientAddress, email))) return refused;
  const figures = config();
  const seen = await accountForSignIn(email);
  // An unknown address or a locked account is verified against the stand-in, so every failure takes one verification.
  const checkable = seen !== null && !isLocked(seen, figures) ? seen : null;
  const matches = checkable ? await verifyPassword(checkable.password_hash, attempt.password) : await verifyAgainstStandIn(attempt.password);
  const result = await withTransaction(async (tx): Promise<SignInResult> => {
    // The same locking read for every attempt, unknown and locked accounts included, so the round trips reveal neither (A2).
    const current = await lockAccount(tx, seen?.id ?? null);
    // Refused and not counted: nothing was checkable, the account has gone, a lock began meanwhile, or its password
    // was changed after the one verified was read.
    if (checkable === null || current === null || isLocked(current, figures) || current.password_hash !== checkable.password_hash) {
      return refused;
    }
    if (matches) {
      await recordSignIn(tx, current.id, now());
      return { ok: true, accountId: current.id, name: current.name };
    }
    await recordWrongPassword(tx, current.id, countSoFar(current, figures) + 1, now());
    return refused;
  });
  if (result.ok) await giveAttemptBack(attempt.clientAddress, email);
  return result;
}
