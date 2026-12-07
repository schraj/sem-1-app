// The cancel link's token (A11, DR-01): 32 random bytes, 43 characters in the link; only its SHA-256 hash is stored.
import { createHash, randomBytes } from "node:crypto";

export const TOKEN_BYTES = 32;

/** The SHA-256 hash of the whole value, as stored and as looked up. */
export function hashToken(token: string): Buffer {
  return createHash("sha256").update(token, "utf8").digest();
}

/** A new token for a booking, with the hash to store. */
export function newCancelToken(): { token: string; hash: Buffer } {
  const token = randomBytes(TOKEN_BYTES).toString("base64url");
  return { token, hash: hashToken(token) };
}
