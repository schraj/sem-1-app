// The administrator's password script (A14, DR-05): the password is asked for, never given as an argument, and only
// its argon2id hash is stored.
import argon2 from "argon2";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { freshDb, runScript, testEnv, type TestDb } from "../support/db";

let db: TestDb;
beforeAll(async () => {
  db = await freshDb();
  await db.sql.query(`INSERT INTO accounts (email, password_hash, name) VALUES
    ('sem-1-w1-a@example.org', 'set by SQL', 'sem-1-w1 A'),
    ('sem-1-w1-twice@example.org', 'set by SQL', 'sem-1-w1 B'),
    ('sem-1-w1-twice@example.org', 'set by SQL', 'sem-1-w1 C'),
    ('Sem-1-W1-A@example.org', 'set by SQL', 'sem-1-w1 D')`);
});
afterAll(async () => { await db?.drop(); });

const hashes = async () => Object.fromEntries((await db.sql.query("SELECT name, password_hash FROM accounts")).rows.map((r) => [r.name, r.password_hash]));

describe("[A14] the set-password script", () => {
  it("[A14] stores an argon2id hash of the password read from standard input on the account with exactly that address", async () => {
    const r = runScript("set-password", ["sem-1-w1-a@example.org"], testEnv(db.url), "sem-1 correct horse\n");
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toMatch(/password set on 1 account with the address sem-1-w1-a@example.org/);
    const h = await hashes();
    expect(h["sem-1-w1 A"]).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    expect(await argon2.verify(h["sem-1-w1 A"], "sem-1 correct horse")).toBe(true);
    expect(h["sem-1-w1 A"]).not.toContain("correct horse");
    expect(h["sem-1-w1 D"]).toBe("set by SQL");
    expect(r.stdout + r.stderr).not.toContain("correct horse");
  });

  it("[A14] sets it on every account with that address and says how many", async () => {
    const r = runScript("set-password", ["sem-1-w1-twice@example.org"], testEnv(db.url), "sem-1 both\n");
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toMatch(/password set on 2 accounts/);
    const h = await hashes();
    expect(await argon2.verify(h["sem-1-w1 B"], "sem-1 both")).toBe(true);
    expect(await argon2.verify(h["sem-1-w1 C"], "sem-1 both")).toBe(true);
  });

  it("[A14] refuses a password given as an argument, and changes nothing", async () => {
    const before = await hashes();
    for (const args of [["sem-1-w1-a@example.org", "sem-1 secret"], [], ["--password=sem-1 secret", "sem-1-w1-a@example.org"]]) {
      const r = runScript("set-password", args, testEnv(db.url), "sem-1 other\n");
      expect(r.status, args.join(" ")).toBe(1);
      expect(r.stderr).toMatch(/give only the account's email address/);
    }
    expect(await hashes()).toEqual(before);
  });

  it("[A14] fails, changing nothing, for an address no account has or an empty password", async () => {
    const before = await hashes();
    const unknown = runScript("set-password", ["sem-1-w1-nobody@example.org"], testEnv(db.url), "sem-1 x\n");
    expect(unknown.status).toBe(1);
    expect(unknown.stderr).toMatch(/no account has the address/);
    const empty = runScript("set-password", ["sem-1-w1-a@example.org"], testEnv(db.url), "\n");
    expect(empty.status).toBe(1);
    expect(empty.stderr).toMatch(/the password is empty/);
    expect(await hashes()).toEqual(before);
  });
});
