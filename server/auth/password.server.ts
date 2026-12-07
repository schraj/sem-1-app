// Password storage (A14, DR-05): only argon2id hashes are stored; a password is never kept or compared as text.
import argon2 from "argon2";

/** DR-05's parameters: 19 MiB of memory, two passes, one lane. */
export const ARGON2_OPTIONS = { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;

export function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, ARGON2_OPTIONS);
}

/**
 * Whether the password, exactly as typed, matches the stored hash. A stored value that is not a readable hash (an
 * account inserted by SQL before its password was set) matches nothing.
 */
export async function verifyPassword(storedHash: string, password: string): Promise<boolean> {
  try {
    return await argon2.verify(storedHash, password);
  } catch {
    return false;
  }
}
