// The tables an administrator writes to by SQL (docs/system-design.md section 5), and the database's own rule that a
// member holds at most one active booking per seminar (A9).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { freshDb, type TestDb } from "../support/db";

let db: TestDb;
beforeAll(async () => { db = await freshDb(); });
afterAll(async () => { await db?.drop(); });

const booking = (seminar: number, account: number, hash: string, cancelled = "NULL") =>
  db.sql.query(
    `INSERT INTO signups (seminar_id, account_id, name, cancel_token_hash, created_at, cancelled_at)
     VALUES ($1, $2, 'sem-1-w1 Member', decode($3, 'hex'), now(), ${cancelled})`,
    [seminar, account, hash],
  );

describe("the schema", () => {
  it("[S-04.02.01] gives a seminar inserted with only title and date a capacity of 20 and empty description, time and room", async () => {
    const { rows } = await db.sql.query(
      "INSERT INTO seminars (title, seminar_date) VALUES ('sem-1-w1 Seminar', '2026-12-24') RETURNING *",
    );
    expect(rows[0]).toMatchObject({ title: "sem-1-w1 Seminar", description: "", start_time: "", room: "", capacity: 20 });
  });

  it("[S-04.02.01] refuses a seminar date that is not a real date (#138)", async () => {
    await expect(db.sql.query("INSERT INTO seminars (title, seminar_date) VALUES ('sem-1-w1 Bad', '24/12/2026x')")).rejects.toThrow();
    await expect(db.sql.query("INSERT INTO seminars (title, seminar_date) VALUES ('sem-1-w1 Bad', '2026-02-30')")).rejects.toThrow();
  });

  it("[S-04.02.03] keeps an account inserted with address, hash and name, active, with an empty department and no failed sign-ins", async () => {
    const { rows } = await db.sql.query(
      "INSERT INTO accounts (email, password_hash, name) VALUES ('sem-1-w1@example.org', 'not-a-hash', 'sem-1-w1 Member') RETURNING *",
    );
    expect(rows[0]).toMatchObject({ department: "", active: true, failed_logins: 0, last_failed: null, last_login: null });
    expect(rows[0].created_at).toBeInstanceOf(Date);
  });

  it("[S-04.02.03] lets two accounts have the same address, as legacy", async () => {
    await db.sql.query("INSERT INTO accounts (email, password_hash, name) VALUES ('sem-1-w1-twice@example.org', 'x', 'A'), ('sem-1-w1-twice@example.org', 'x', 'B')");
    const { rows } = await db.sql.query("SELECT count(*)::int AS n FROM accounts WHERE email = 'sem-1-w1-twice@example.org'");
    expect(rows[0].n).toBe(2);
  });

  it("[A9] refuses a second active booking for the same account and seminar", async () => {
    await booking(901, 1, "01");
    await expect(booking(901, 1, "02")).rejects.toMatchObject({ code: "23505", constraint: "signups_one_active_idx" });
  });

  it("[A9] allows a new booking once the earlier one is cancelled, and keeps both", async () => {
    await booking(902, 1, "03", "now()");
    await booking(902, 1, "04");
    const { rows } = await db.sql.query("SELECT count(*)::int AS n FROM signups WHERE seminar_id = 902");
    expect(rows[0].n).toBe(2);
    await expect(booking(902, 1, "05")).rejects.toMatchObject({ code: "23505" });
  });

  it("[A9] allows the same account on another seminar and another account on the same seminar", async () => {
    await booking(903, 1, "06");
    await booking(904, 1, "07");
    await booking(903, 2, "08");
  });

  it("[S-04.02.02] keeps a booking whose seminar or account no longer exists (no foreign keys, DR-03)", async () => {
    await booking(99999, 99999, "09");
  });

  it("creates the limiter table in the layout the limiter library expects (spike S2)", async () => {
    const { rows } = await db.sql.query(
      "SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'sign_in_limits' ORDER BY ordinal_position",
    );
    expect(rows).toEqual([
      { column_name: "key", data_type: "character varying" },
      { column_name: "points", data_type: "integer" },
      { column_name: "expire", data_type: "bigint" },
    ]);
  });
});
