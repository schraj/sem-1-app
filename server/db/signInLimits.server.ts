// The rows of the failed-sign-in counts per client address (A4, A19). rate-limiter-flexible reads and writes them;
// these are the deletions that keep a count no longer than A19 allows.
import { db } from "./pool.server";

/** Deletes the counts whose window or block ended before `nowMs` (the table's `expire`, in milliseconds). */
export async function deleteEndedSignInLimits(nowMs: number): Promise<void> {
  await db().query("DELETE FROM sign_in_limits WHERE expire <= $1", [nowMs]);
}

/** Deletes a count that holds no failure (after a success gave its unit back); a count with failures is kept. */
export async function deleteSpentSignInLimit(storedKey: string): Promise<void> {
  await db().query("DELETE FROM sign_in_limits WHERE key = $1 AND points <= 0", [storedKey]);
}
