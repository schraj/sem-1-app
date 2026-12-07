// The reference-data script (A28, QR-19): the settings rows and nothing else; it never overwrites a value.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { freshDb, runScript, testEnv, type TestDb } from "../support/db";

let db: TestDb;
beforeAll(async () => { db = await freshDb(); });
afterAll(async () => { await db?.drop(); });

const counts = async () => {
  const { rows } = await db.sql.query(
    "SELECT (SELECT count(*) FROM accounts)::int AS accounts, (SELECT count(*) FROM seminars)::int AS seminars, (SELECT count(*) FROM signups)::int AS signups",
  );
  return rows[0];
};
const settings = async () => Object.fromEntries((await db.sql.query("SELECT name, value FROM settings")).rows.map((r) => [r.name, r.value]));

describe("[A28] [QR-19] the reference-data script", () => {
  it("[A28] [QR-19] creates the five settings with the shipped values on an empty database, and no account, seminar or booking", async () => {
    const r = runScript("reference-data", [], testEnv(db.url));
    expect(r.status, r.stderr).toBe(0);
    expect(await settings()).toEqual({
      site_name: "Staff Development Seminars",
      contact_email: "staffdev@example.org",
      mail_from: "Staff Development <staffdev@example.org>",
      timezone: "Europe/London",
      waitlist_enabled: "0",
    });
    expect(await counts()).toEqual({ accounts: 0, seminars: 0, signups: 0 });
  });

  it("[A28] changes no value that exists when run again, and recreates only a missing row", async () => {
    await db.sql.query("UPDATE settings SET value = 'sem-1-w1 Site' WHERE name = 'site_name'");
    await db.sql.query("DELETE FROM settings WHERE name = 'contact_email'");
    const r = runScript("reference-data", [], { ...testEnv(db.url), REFERENCE_SITE_NAME: "sem-1-w1 Other" });
    expect(r.status, r.stderr).toBe(0);
    const s = await settings();
    expect(s.site_name).toBe("sem-1-w1 Site");
    expect(s.contact_email).toBe("staffdev@example.org");
    expect(Object.keys(s)).toHaveLength(5);
    expect(await counts()).toEqual({ accounts: 0, seminars: 0, signups: 0 });
  });

  it("[A28] uses the values the environment gives for the rows it creates", async () => {
    await db.sql.query("DELETE FROM settings");
    const r = runScript("reference-data", [], {
      ...testEnv(db.url),
      REFERENCE_SITE_NAME: "sem-1-w1 Training",
      REFERENCE_CONTACT_EMAIL: "sem-1-w1@example.org",
      REFERENCE_MAIL_FROM: "sem-1-w1 <sem-1-w1@example.org>",
      REFERENCE_TIMEZONE: "Europe/Dublin",
    });
    expect(r.status, r.stderr).toBe(0);
    expect(await settings()).toEqual({
      site_name: "sem-1-w1 Training",
      contact_email: "sem-1-w1@example.org",
      mail_from: "sem-1-w1 <sem-1-w1@example.org>",
      timezone: "Europe/Dublin",
      waitlist_enabled: "0",
    });
  });
});
