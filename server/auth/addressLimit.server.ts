// The limit on failed sign-ins per client address (A4, DR-10), counted in PostgreSQL by rate-limiter-flexible.
import { isIP } from "node:net";
import ipaddr from "ipaddr.js";
import { RateLimiterPostgres, RateLimiterRes } from "rate-limiter-flexible";
import { config } from "../config/config.server";
import { db } from "../db/pool.server";
import { deleteEndedSignInLimits, deleteSpentSignInLimit } from "../db/signInLimits.server";
import { now } from "../time/time.server";

/**
 * The key a client address is counted under: an IPv4 address as it is (also when it arrives as `::ffff:a.b.c.d`), an
 * IPv6 address by its /64 network, anything else as given.
 */
export function addressKey(address: string): string {
  if (!isIP(address)) return address;
  const parsed = ipaddr.process(address);
  if (parsed.kind() === "ipv4") return parsed.toString();
  const groups = (parsed as ipaddr.IPv6).parts.slice(0, 4).map((g) => g.toString(16).padStart(4, "0"));
  return `${groups.join(":")}::/64`;
}

/** How often the counts whose window or block has ended are deleted (A19). */
export const SIGN_IN_LIMIT_PRUNE_SECONDS = 60;

let limiter: RateLimiterPostgres | undefined;

function addressLimiter(): RateLimiterPostgres {
  if (!limiter) {
    const c = config();
    limiter = new RateLimiterPostgres({
      storeClient: db(),
      storeType: "pool",
      tableName: "sign_in_limits",
      tableCreated: true, // the migration owns the table (spike S2)
      // The library would keep ended counts for an hour more; pruneSignInLimits deletes them instead (A19).
      clearExpiredByTimeout: false,
      points: c.signinAddressLimit,
      duration: c.signinAddressWindowMinutes * 60,
      blockDuration: c.signinAddressBlockMinutes * 60,
    });
  }
  return limiter;
}

/**
 * Takes one unit of this address's allowance before a password is checked. False when the address is blocked; the
 * attempt that starts the block logs it, once (A4). A failure of the store is thrown (the request ends on the error
 * page).
 */
export async function takeAttempt(key: string): Promise<boolean> {
  const l = addressLimiter();
  try {
    await l.consume(key, 1);
    return true;
  } catch (rejection) {
    if (!(rejection instanceof RateLimiterRes)) throw rejection;
    if (rejection.consumedPoints === l.points + 1) console.log(`sign-in refused: address blocked (${key})`);
    return false;
  }
}

/** Gives the unit back after a successful sign-in, so that only failures count; a count left empty is deleted (A19). */
export async function giveAttemptBack(key: string): Promise<void> {
  const l = addressLimiter();
  await l.reward(key, 1);
  await deleteSpentSignInLimit(l.getKey(key));
}

/** Deletes the counts whose window or block has ended (A19). */
export async function pruneSignInLimits(): Promise<void> {
  await deleteEndedSignInLimits(now().getTime());
}

let pruning: NodeJS.Timeout | undefined;

/** Starts the prune every SIGN_IN_LIMIT_PRUNE_SECONDS, once per process; it never keeps the process alive. */
export function startSignInLimitPrune(): void {
  if (pruning) return;
  pruning = setInterval(() => {
    pruneSignInLimits().catch((err: unknown) => console.error(`sign-in limit prune failed: ${err instanceof Error ? err.message : String(err)}`));
  }, SIGN_IN_LIMIT_PRUNE_SECONDS * 1000);
  pruning.unref();
}
