// Password storage (A14, DR-05): only argon2id hashes are stored; a password is never kept or compared as text.
import argon2 from "argon2";

/** DR-05's parameters: 19 MiB of memory, two passes, one lane. */
export const ARGON2_OPTIONS = { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;

export function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, ARGON2_OPTIONS);
}

/**
 * Verified when an attempt has no hash of its own to check against (unknown address, locked account, a stored value
 * that is not a readable hash), so that every failure takes the time of one verification (A2). No password matches it.
 */
const STAND_IN_HASH = "$argon2id$v=19$m=19456,t=2,p=1$2Biyd5A+dQ2/eM5fKbATjg$rd8yOvwdzfNkki5O8AkFINjrruneu3EuC1EuZ2pbycg";

/** Takes the time of one verification and matches nothing (A2). */
export async function verifyAgainstStandIn(password: string): Promise<false> {
  await argon2.verify(STAND_IN_HASH, password);
  return false;
}

/**
 * Whether the password, exactly as typed, matches the stored hash. A stored value that is not a readable hash (an
 * account inserted by SQL before its password was set) matches nothing, after the same work as any other failure.
 */
export async function verifyPassword(storedHash: string, password: string): Promise<boolean> {
  let readable: Promise<boolean>;
  try {
    readable = argon2.verify(storedHash, password);
  } catch {
    return verifyAgainstStandIn(password);
  }
  return readable.catch(() => verifyAgainstStandIn(password));
}
