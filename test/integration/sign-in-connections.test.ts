// A3 (#181): no database connection is held while a password is verified, so a burst of sign-ins cannot take the pool
// from the other pages. argon2 is loaded by Node, not by Vite, so the application's verifications go through the same
// module object this test instruments.
import argon2 from "argon2";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { startApp, type TestApp } from "../support/app";
import { addAccount, attempt } from "../support/signIn";

let t: TestApp;
let id: number;
let checkedOut: () => number;
const realVerify = argon2.verify.bind(argon2);
beforeAll(async () => {
  t = await startApp({ SIGNIN_ADDRESS_LIMIT: "100000" });
  id = await addAccount(t.db, "sem-1-ansd-conn@example.org", "conn-pass", "sem-1-ansD Conn");
  const { db } = await t.load<typeof import("../../server/db/pool.server")>("./server/db/pool.server.ts");
  checkedOut = () => db().totalCount - db().idleCount;
}, 60_000);
afterAll(async () => { await t?.close(); });

/** The pool's checked-out connections at the start of each verification made during `work`. */
async function heldDuringVerification(work: () => Promise<unknown>): Promise<number[]> {
  const held: number[] = [];
  const spy = vi.spyOn(argon2, "verify").mockImplementation(async (...args: Parameters<typeof argon2.verify>) => {
    held.push(checkedOut());
    return realVerify(...args);
  });
  try {
    await work();
  } finally {
    spy.mockRestore();
  }
  return held;
}

describe("[A3] [A2] the password is checked with no connection held", () => {
  it("[A3] [A2] holds no database connection while verifying, for the right password, a wrong one, an unknown address and a locked account", async () => {
    const cases: Array<[string, Record<string, string>, number]> = [
      ["right", { email: "sem-1-ansd-conn@example.org", password: "conn-pass" }, 302],
      ["wrong", { email: "sem-1-ansd-conn@example.org", password: "wrong" }, 200],
      ["unknown", { email: "sem-1-ansd-nobody@example.org", password: "conn-pass" }, 200],
    ];
    for (const [name, fields, status] of cases) {
      const held = await heldDuringVerification(async () => expect((await attempt(request(t.app), fields)).status, name).toBe(status));
      expect(held, name).toEqual([0]);
    }
    await t.db.sql.query("UPDATE accounts SET failed_logins = 5, last_failed = now() WHERE id = $1", [id]);
    const held = await heldDuringVerification(async () => expect((await attempt(request(t.app), { email: "sem-1-ansd-conn@example.org", password: "conn-pass" })).status).toBe(200));
    expect(held, "locked").toEqual([0]);
    await t.db.sql.query("UPDATE accounts SET failed_logins = 0, last_failed = NULL WHERE id = $1", [id]);
  });
});
