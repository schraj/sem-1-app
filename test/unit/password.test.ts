// Password hashing (A14, QR-22, DR-05).
import argon2 from "argon2";
import { describe, expect, it, vi } from "vitest";
import { hashPassword, verifyPassword } from "../../server/auth/password.server";

describe("[A14] password hashing", () => {
  it("[A14] [QR-22] stores a salted argon2id hash with DR-05's parameters, never the password", async () => {
    const a = await hashPassword("bergen22");
    const b = await hashPassword("bergen22");
    expect(a).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$[A-Za-z0-9+/]{22}\$[A-Za-z0-9+/]{43}$/);
    expect(a).not.toContain("bergen22");
    expect(a).not.toBe(b);
  });

  it("[A14] verifies the password exactly as typed", async () => {
    const h = await hashPassword("Lagos1984");
    expect(await verifyPassword(h, "Lagos1984")).toBe(true);
    expect(await verifyPassword(h, "lagos1984")).toBe(false);
    expect(await verifyPassword(h, " Lagos1984")).toBe(false);
    expect(await verifyPassword(h, "")).toBe(false);
  });

  it("[A14] [A2] treats a stored value that is not a readable hash as matching nothing, its own text included", async () => {
    expect(await verifyPassword("bergen22", "bergen22")).toBe(false);
    expect(await verifyPassword("", "")).toBe(false);
    expect(await verifyPassword("$argon2id$v=19$m=19456,t=2,p=1$broken", "x")).toBe(false);
  });

  it("[A2] takes one full verification for an unreadable stored value, as for an unknown address", async () => {
    const spy = vi.spyOn(argon2, "verify");
    try {
      for (const stored of ["-", "", "$argon2id$v=19$m=19456,t=2,p=1$broken"]) {
        spy.mockClear();
        expect(await verifyPassword(stored, "bergen22"), stored).toBe(false);
        const settled = await Promise.allSettled(spy.mock.results.map((r) => r.value as Promise<boolean>));
        // One verification ran to the end (against the stand-in hash), not only a refusal to read the value.
        expect(settled.filter((s) => s.status === "fulfilled"), stored).toHaveLength(1);
      }
    } finally {
      spy.mockRestore();
    }
  });
});
