// The limit on failed sign-ins per client address (A4, DR-10), counted in PostgreSQL by rate-limiter-flexible.
import { isIPv4, isIPv6 } from "node:net";
import { RateLimiterPostgres, RateLimiterRes } from "rate-limiter-flexible";
import { config } from "../config/config.server";
import { db } from "../db/pool.server";

/**
 * The key a client address is counted under: an IPv4 address as it is (also when it arrives as `::ffff:a.b.c.d`), an
 * IPv6 address by its /64 network, anything else as given.
 */
export function addressKey(address: string): string {
  const plain = address.replace(/%.*$/, "");
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(plain);
  if (mapped) return mapped[1]!;
  if (isIPv4(plain) || !isIPv6(plain)) return plain;
  return `${expandIPv6(plain).slice(0, 4).join(":")}::/64`;
}

/** The eight groups of an IPv6 address, each as four lower-case hex digits. */
function expandIPv6(address: string): string[] {
  let text = address.toLowerCase();
  const v4 = /(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(text);
  if (v4) {
    const [a, b, c, d] = v4.slice(1).map(Number) as [number, number, number, number];
    text = text.slice(0, v4.index) + `${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
  }
  const [head, tail] = text.includes("::") ? text.split("::") as [string, string] : [text, undefined];
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const groups = tail === undefined ? left : [...left, ...Array(8 - left.length - right.length).fill("0"), ...right];
  return groups.map((g) => g.padStart(4, "0"));
}

let limiter: RateLimiterPostgres | undefined;

function addressLimiter(): RateLimiterPostgres {
  if (!limiter) {
    const c = config();
    limiter = new RateLimiterPostgres({
      storeClient: db(),
      storeType: "pool",
      tableName: "sign_in_limits",
      tableCreated: true, // the migration owns the table (spike S2)
      points: c.signinAddressLimit,
      duration: c.signinAddressWindowMinutes * 60,
      blockDuration: c.signinAddressBlockMinutes * 60,
    });
  }
  return limiter;
}

/**
 * Takes one unit of this address's allowance before a password is checked. False when the address is blocked; a
 * failure of the store is thrown (the request ends on the error page).
 */
export async function takeAttempt(key: string): Promise<boolean> {
  try {
    await addressLimiter().consume(key, 1);
    return true;
  } catch (rejection) {
    if (rejection instanceof RateLimiterRes) return false;
    throw rejection;
  }
}

/** Gives the unit back after a successful sign-in, so that only failures count. */
export async function giveAttemptBack(key: string): Promise<void> {
  await addressLimiter().reward(key, 1);
}
