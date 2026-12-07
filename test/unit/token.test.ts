// The cancel token (A11, DR-01): 32 random bytes, 43 characters in a link; only its SHA-256 hash is stored.
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { hashToken, newCancelToken } from "../../server/cancel/token.server";

describe("[A11] the cancel token", () => {
  it("[A11] is 43 link-safe characters, different each time, stored as the SHA-256 hash of the whole value", () => {
    const a = newCancelToken();
    const b = newCancelToken();
    expect(a.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(a.token).not.toBe(b.token);
    expect(a.hash).toEqual(createHash("sha256").update(a.token).digest());
    expect(hashToken(a.token)).toEqual(a.hash);
    expect(hashToken(a.token + "x")).not.toEqual(a.hash);
  });
});
