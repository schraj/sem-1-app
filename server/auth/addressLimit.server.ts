// The limit on failed sign-ins per client address and account address together (A4; DR-10's figures, DR-16's key),
// counted in PostgreSQL by rate-limiter-flexible.
import { createHash } from "node:crypto";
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

/**
 * The key one allowance is counted under: the client address's key and the typed account address, the latter as
 * sign-in matches it (already trimmed and lower-cased) and stored only as its SHA-256 in hex, so that the table holds
 * no email and a key of any length fits its column (DR-16).
 */
export function allowanceKey(clientAddress: string, email: string): string {
  return `${addressKey(clientAddress)} ${createHash("sha256").update(email, "utf8").digest("hex")}`;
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
 * Takes one unit of this client address's allowance for this (normalised) account address before a password is
 * checked. False when the pair is blocked; the attempt that starts the block logs it, once, naming the client address
 * and not the email (A4). A failure of the store is thrown (the request ends on the error page).
 */
export async function takeAttempt(clientAddress: string, email: string): Promise<boolean> {
  const l = addressLimiter();
  try {
    await l.consume(allowanceKey(clientAddress, email), 1);
    return true;
  } catch (rejection) {
    if (!(rejection instanceof RateLimiterRes)) throw rejection;
    if (rejection.consumedPoints === l.points + 1) console.log(`sign-in refused: address blocked for one account (${addressKey(clientAddress)})`);
    return false;
  }
}

/** Gives the unit back after a successful sign-in, so that only failures count; a count left empty is deleted (A19). */
export async function giveAttemptBack(clientAddress: string, email: string): Promise<void> {
  const l = addressLimiter();
  const key = allowanceKey(clientAddress, email);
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
