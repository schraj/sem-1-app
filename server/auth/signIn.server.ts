// Signing in (F-01.01): legacy's rule (login.php at cd6344d) with the defects the design fixes (A2-A4).
import { config } from "../config/config.server";
import { lockAccountForSignIn, recordSignIn, recordWrongPassword } from "../db/accounts.server";
import { withTransaction } from "../db/pool.server";
import { now, secondsSince } from "../time/time.server";
import { addressKey, giveAttemptBack, takeAttempt } from "./addressLimit.server";
import { verifyPassword } from "./password.server";

/** The characters PHP's trim() removes (legacy trims the typed address with it). */
// eslint-disable-next-line no-control-regex
const TRIMMED = /^[ \t\n\r\0\x0B]+|[ \t\n\r\0\x0B]+$/g;

/** The typed address as legacy reads it: trimmed, and its ASCII letters lower-cased (PHP's strtolower). */
export function normaliseEmail(typed: string): string {
  return typed.replace(TRIMMED, "").replace(/[A-Z]/g, (c) => c.toLowerCase());
}

/**
 * Verified when an attempt has no account to check against (unknown address, locked account), so that every failure
 * takes the time of one verification (A2). No password matches it.
 */
const STAND_IN_HASH = "$argon2id$v=19$m=19456,t=2,p=1$2Biyd5A+dQ2/eM5fKbATjg$rd8yOvwdzfNkki5O8AkFINjrruneu3EuC1EuZ2pbycg";

export type SignInResult = { ok: true; accountId: number; name: string } | { ok: false; email: string };

/** One sign-in attempt from a client address. */
export async function signIn(attempt: { email: string; password: string; clientAddress: string }): Promise<SignInResult> {
  const email = normaliseEmail(attempt.email);
  const key = addressKey(attempt.clientAddress);
  if (!(await takeAttempt(key))) {
    console.log(`sign-in refused: address blocked (${key})`);
    return { ok: false, email };
  }
  const cfg = config();
  const result = await withTransaction(async (tx): Promise<SignInResult> => {
    const account = await lockAccountForSignIn(tx, email);
    const locked =
      account !== null &&
      account.failed_logins >= cfg.maxLoginAttempts &&
      account.last_failed !== null &&
      secondsSince(account.last_failed) < cfg.lockoutMinutes * 60;
    if (account === null || locked) {
      await verifyPassword(STAND_IN_HASH, attempt.password);
      return { ok: false, email };
    }
    if (await verifyPassword(account.password_hash, attempt.password)) {
      await recordSignIn(tx, account.id, now());
      return { ok: true, accountId: account.id, name: account.name };
    }
    await recordWrongPassword(tx, account.id, now());
    return { ok: false, email };
  });
  if (result.ok) await giveAttemptBack(key);
  return result;
}
