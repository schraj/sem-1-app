// A3: attempts on one account are decided one at a time, from the count and lock the attempt before left. Held here
// deterministically: a second connection holds the account's row while an attempt waits for it, and changes the
// account before letting go; and with bursts that race with a lock that has just ended (D-22).
import pg from "pg";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startApp, type TestApp } from "../support/app";
import { addAccount, attempt } from "../support/signIn";

let t: TestApp;
let id: number;
const EMAIL = "sem-1-ansd-rowlock@example.org";
beforeAll(async () => {
  t = await startApp({ SIGNIN_ADDRESS_LIMIT: "100000" });
  id = await addAccount(t.db, EMAIL, "rowlock-pass", "sem-1-ansD Rowlock");
}, 60_000);
afterAll(async () => { await t?.close(); });

const account = async () => (await t.db.sql.query("SELECT failed_logins FROM accounts WHERE id = $1", [id])).rows[0] as { failed_logins: number };
const set = (count: number, lastFailed: string) =>
  t.db.sql.query(`UPDATE accounts SET failed_logins = $2, last_failed = ${lastFailed} WHERE id = $1`, [id, count]);

/** Waits until a session of this test's database waits for a lock: the attempt has reached the account's row. */
async function attemptWaitsAtTheRow(): Promise<void> {
  for (let i = 0; i < 500; i++) {
    const { rows } = await t.db.sql.query(
      "SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock'",
    );
    if (rows[0].n > 0) return;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error("no attempt waited at the account's row");
}

/**
 * Holds the account's row on another connection while one attempt is made; once the attempt waits at the row, sets
 * the account's count and time as `change` says and lets go. Returns the attempt's status.
 */
async function attemptWhileRowHeld(password: string, change: { count: number; lastFailed: string }): Promise<number> {
  const holder = new pg.Client({ connectionString: t.db.url });
  await holder.connect();
  try {
    await holder.query("BEGIN");
    await holder.query("SELECT 1 FROM accounts WHERE id = $1 FOR UPDATE", [id]);
    // A supertest request is sent only once it is awaited or chained: chain it now, wait for it later.
    const pending = attempt(request(t.app), { email: EMAIL, password }).then((r) => r.status);
    await attemptWaitsAtTheRow();
    await holder.query(`UPDATE accounts SET failed_logins = $2, last_failed = ${change.lastFailed} WHERE id = $1`, [id, change.count]);
    await holder.query("COMMIT");
    return await pending;
  } finally {
    await holder.end();
  }
}

describe("[A3] attempts on one account are decided one at a time, under the account's row lock", () => {
  it("[A3] a wrong password waiting at the row counts from the count the holder left, not from the count it first read", async () => {
    await set(0, "NULL");
    expect(await attemptWhileRowHeld("wrong", { count: 3, lastFailed: "now()" })).toBe(200);
    expect((await account()).failed_logins).toBe(4);
  });

  it("[A3] the right password waiting at the row is refused when the holder locked the account, and nothing is counted", async () => {
    await set(4, "now()");
    expect(await attemptWhileRowHeld("rowlock-pass", { count: 5, lastFailed: "now()" })).toBe(200);
    expect((await account()).failed_logins).toBe(5);
  });
});

describe("[A3] the count starting again after a lock, under simultaneous attempts (D-22)", () => {
  it("[A3] twelve simultaneous wrong passwords just after a lock has ended count from zero to exactly the maximum, and the right password is then refused", async () => {
    await set(5, "now() - interval '16 minutes'");
    const results = await Promise.all(Array.from({ length: 12 }, () => attempt(request(t.app), { email: EMAIL, password: "wrong" })));
    expect(results.map((r) => r.status)).toEqual(Array(12).fill(200));
    expect((await account()).failed_logins).toBe(5);
    expect((await attempt(request(t.app), { email: EMAIL, password: "rowlock-pass" })).status).toBe(200);
  });

  it("[A3] the right password among eleven simultaneous wrong ones just after a lock has ended signs in at most once, and the count ends at the maximum", async () => {
    await set(5, "now() - interval '16 minutes'");
    const results = await Promise.all(
      Array.from({ length: 12 }, (_, i) => attempt(request(t.app), { email: EMAIL, password: i === 6 ? "rowlock-pass" : "wrong" })),
    );
    // Whenever the right password is decided, at most four wrong ones came before it and at least seven come after,
    // counted from zero again: the count always ends at five.
    expect(results.filter((r) => r.status === 302).length).toBeLessThanOrEqual(1);
    expect((await account()).failed_logins).toBe(5);
  });
});
