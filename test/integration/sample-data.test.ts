// The sample-data script (S-04.03.08, S-04.03.09): legacy's sample data (setup/reset.php at cd6344d of the legacy
// code), in place of everything in the four tables, numbered from 1 again; refused unless switched on; one transaction.
import { readFileSync } from "node:fs";
import argon2 from "argon2";
import { DateTime } from "luxon";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { freshDb, runScript, testEnv, type TestDb } from "../support/db";

let db: TestDb;
beforeAll(async () => { db = await freshDb(); });
afterAll(async () => { await db?.drop(); });

const allowed = () => ({ ...testEnv(db.url), ALLOW_SAMPLE_DATA: "yes" });
const londonToday = () => DateTime.now().setZone("Europe/London").startOf("day");

// Legacy's sample accounts: email, password, name, department, active.
const ACCOUNTS = [
  ["anna.berg@example.org", "bergen22", "Anna Berg", "Finance", true],
  ["tom.okafor@example.org", "Lagos1984", "Tom Okafor", "Estates", true],
  ["priya.shah@example.org", "bookworm", "Priya Shah", "Library", true],
  ["david.mills@example.org", "password1", "David Mills", "IT Services", true],
  ["helen.cho@example.org", "tulip5", "Helen Cho", "Research Office", true],
  ["marek.nowak@example.org", "krakow99", "Marek Nowak", "Chemistry", true],
  ["sarah.jones@example.org", "Spring2019", "Sarah Jones", "Human Resources", true],
  ["li.wei@example.org", "quantum7", "Li Wei", "Physics", true],
  ["fiona.grant@example.org", "fgrant01", "Fiona Grant", "Student Services", true],
  ["jamal.reid@example.org", "reid1966", "Jamal Reid", "History", true],
  ["ruth.evans@example.org", "evans123", "Ruth Evans", "Admissions", false],
  ["oliver.brown@example.org", "maps4ever", "Oliver Brown", "Geography", true],
] as const;

const SEMINARS = [
  ["Statistics Refresher", 14, "10:00", "Maths Building 1.05", 20, "A gentle run through the basics for anyone who has to read or present figures."],
  ["Writing Grant Proposals", -14, "14:00", "Library Seminar Room", 15, ""],
  ["Ethics in Fieldwork", 7, "13:30", "Arts Tower 4.12", 4, "Small group discussion. Please bring a case from your own work if you have one."],
  ["Introduction to Research Data Management", 0, "09:30", "Library Seminar Room", 25, "Storing, sharing and archiving research data."],
  ["Spreadsheet Basics", -2, "10:00", "IT Training Room", 12, ""],
  ["Presenting with Confidence", 1, "14:00", "Main Hall Room 2", 16, "Practical session, you will give a short talk."],
  ["Copyright for Teaching", 7, "15:00", "Library Seminar Room", 30, "What you can and cannot put on the course pages."],
  ["Open Access Publishing", 30, "11:00", "Library Seminar Room", 25, ""],
] as const;

// seminar, account, dietary, cancelled
const SIGNUPS = [
  [5, 2, "", false], [5, 6, "", true], [2, 9, "Vegetarian", false], [3, 1, "", false], [3, 2, "No nuts please", false],
  [3, 3, "", false], [3, 4, "Vegan", false], [4, 7, "", false], [4, 8, "Gluten free", false], [1, 1, "", false],
  [1, 5, "", false], [8, 3, "", false],
] as const;

async function table(name: string) {
  return (await db.sql.query(`SELECT * FROM ${name} ORDER BY id`)).rows;
}

describe("[S-04.03.08] [S-04.03.09] the sample-data script", () => {
  it("[S-04.03.08] [A15] refuses to run unless ALLOW_SAMPLE_DATA is exactly yes, and changes nothing", async () => {
    await db.sql.query("INSERT INTO settings (name, value) VALUES ('site_name', 'sem-1-w1 Before')");
    for (const value of [undefined, "", "1", "true", "YES"]) {
      const env = value === undefined ? testEnv(db.url) : { ...testEnv(db.url), ALLOW_SAMPLE_DATA: value };
      const r = runScript("sample-data", [], env);
      expect(r.status, String(value)).toBe(1);
      expect(r.stderr).toMatch(/refused/);
    }
    expect((await db.sql.query("SELECT name, value FROM settings")).rows).toEqual([{ name: "site_name", value: "sem-1-w1 Before" }]);
  });

  it("[A15] is not switched on in the example configuration a live install copies", () => {
    expect(readFileSync(".env.example", "utf8")).not.toMatch(/ALLOW_SAMPLE_DATA/);
  });

  it("[S-04.03.09] loads legacy's settings, accounts, seminars and bookings, numbered from 1, in place of what was there", async () => {
    await db.sql.query("INSERT INTO accounts (email, password_hash, name) VALUES ('sem-1-w1@example.org', 'x', 'sem-1-w1 Extra')");
    await db.sql.query("INSERT INTO seminars (title, seminar_date) VALUES ('sem-1-w1 Extra', '2026-01-01')");
    for (let run = 1; run <= 2; run++) {
      const before = londonToday();
      const startedAt = Date.now();
      const r = runScript("sample-data", [], allowed());
      const after = londonToday();
      expect(r.status, r.stderr).toBe(0);
      expect(before.equals(after), "the test ran across midnight in London; run it again").toBe(true);

      const settings = (await db.sql.query("SELECT name, value FROM settings ORDER BY name")).rows;
      expect(settings).toEqual([
        { name: "contact_email", value: "staffdev@example.org" },
        { name: "mail_from", value: "Staff Development <staffdev@example.org>" },
        { name: "site_name", value: "Staff Development Seminars" },
        { name: "timezone", value: "Europe/London" },
        { name: "waitlist_enabled", value: "0" },
      ]);

      const accounts = await table("accounts");
      expect(accounts.map((a) => [a.id, a.email, a.name, a.department, a.active, a.failed_logins, a.last_failed, a.last_login]))
        .toEqual(ACCOUNTS.map(([email, , name, department, active], i) => [i + 1, email, name, department, active, 0, null, null]));
      const created = DateTime.fromJSDate(accounts[0].created_at).setZone("Europe/London");
      expect(created.toISODate()).toBe(before.minus({ days: 400 }).toISODate());

      const seminars = (await db.sql.query("SELECT *, seminar_date::text AS seminar_date FROM seminars ORDER BY id")).rows;
      expect(seminars.map((m) => [m.id, m.title, m.seminar_date, m.start_time, m.room, m.capacity, m.description]))
        .toEqual(SEMINARS.map(([title, days, time, room, capacity, description], i) => [i + 1, title, before.plus({ days }).toISODate(), time, room, capacity, description]));

      const signups = await table("signups");
      expect(signups.map((g) => [g.id, g.seminar_id, g.account_id, g.name, g.dietary, g.cancelled_at === null]))
        .toEqual(SIGNUPS.map(([seminar, account, dietary, cancelled], i) => [i + 1, seminar, account, ACCOUNTS[account - 1]![2], dietary, !cancelled]));
      for (const g of signups) {
        const made = g.created_at.getTime();
        expect(Math.abs(made - (startedAt - 20 * 86400_000))).toBeLessThan(2 * 3600_000 + 60_000); // 20 calendar days in London
        if (g.cancelled_at) expect(g.cancelled_at.getTime() - made).toBe(86400_000);
        expect(g.cancel_token_hash).toHaveLength(32);
      }
      expect(new Set(signups.map((g) => g.cancel_token_hash.toString("hex"))).size).toBe(12);
    }
  });

  it("[S-04.03.09] seeds what the parity suite relies on: Ethics in Fieldwork full, Ruth inactive, Marek's booking cancelled", async () => {
    const r = runScript("sample-data", [], allowed());
    expect(r.status, r.stderr).toBe(0);
    const { rows } = await db.sql.query(`
      SELECT m.title, m.capacity, count(g.id) FILTER (WHERE g.cancelled_at IS NULL)::int AS active
      FROM seminars m LEFT JOIN signups g ON g.seminar_id = m.id GROUP BY m.id ORDER BY m.id`);
    expect(rows.map((x) => [x.title, x.active])).toEqual([
      ["Statistics Refresher", 2], ["Writing Grant Proposals", 1], ["Ethics in Fieldwork", 4],
      ["Introduction to Research Data Management", 2], ["Spreadsheet Basics", 1], ["Presenting with Confidence", 0],
      ["Copyright for Teaching", 0], ["Open Access Publishing", 1],
    ]);
    expect(rows[2].capacity).toBe(4);
    expect((await db.sql.query("SELECT name FROM accounts WHERE NOT active")).rows).toEqual([{ name: "Ruth Evans" }]);
    expect((await db.sql.query("SELECT name FROM signups WHERE cancelled_at IS NOT NULL")).rows).toEqual([{ name: "Marek Nowak" }]);
  });

  it("[A14] [QR-22] stores every sample password only as a DR-05 argon2id hash that verifies, and no stored value equals a password", async () => {
    const r = runScript("sample-data", [], allowed());
    expect(r.status, r.stderr).toBe(0);
    const accounts = await table("accounts");
    const passwords: string[] = ACCOUNTS.map((a) => a[1]);
    const everyValue = (await db.sql.query(`
      SELECT value AS v FROM settings UNION ALL
      SELECT unnest(ARRAY[email, password_hash, name, department]) FROM accounts UNION ALL
      SELECT unnest(ARRAY[title, description, start_time, room]) FROM seminars UNION ALL
      SELECT unnest(ARRAY[name, dietary, encode(cancel_token_hash, 'hex')]) FROM signups`)).rows.map((x) => x.v);
    for (const p of passwords) expect(everyValue.filter((v) => v.includes(p)), p).toEqual([]);
    for (const [i, a] of accounts.entries()) {
      expect(a.password_hash).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
      expect(await argon2.verify(a.password_hash, ACCOUNTS[i]![1])).toBe(true);
      expect(await argon2.verify(a.password_hash, ACCOUNTS[i]![1] + "x")).toBe(false);
    }
  });

  it("[S-04.03.08] leaves the old data in place when loading fails part-way (one transaction)", async () => {
    await db.sql.query("TRUNCATE settings, accounts, seminars, signups RESTART IDENTITY");
    await db.sql.query("INSERT INTO settings (name, value) VALUES ('site_name', 'sem-1-w1 Kept')");
    await db.sql.query("INSERT INTO accounts (email, password_hash, name) VALUES ('sem-1-w1@example.org', 'x', 'sem-1-w1 Kept')");
    await db.sql.query(`
      CREATE FUNCTION sem1_w1_fail() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN IF NEW.id = 12 THEN RAISE EXCEPTION 'sem-1-w1 forced failure'; END IF; RETURN NEW; END $$;
      CREATE TRIGGER sem1_w1_fail BEFORE INSERT ON signups FOR EACH ROW EXECUTE FUNCTION sem1_w1_fail();`);
    try {
      const r = runScript("sample-data", [], allowed());
      expect(r.status).not.toBe(0);
      expect(r.stderr).toMatch(/sem-1-w1 forced failure/);
      expect((await db.sql.query("SELECT value FROM settings")).rows).toEqual([{ value: "sem-1-w1 Kept" }]);
      expect((await db.sql.query("SELECT name FROM accounts")).rows).toEqual([{ name: "sem-1-w1 Kept" }]);
      expect((await db.sql.query("SELECT count(*)::int AS n FROM seminars")).rows[0].n).toBe(0);
      expect((await db.sql.query("SELECT count(*)::int AS n FROM signups")).rows[0].n).toBe(0);
    } finally {
      await db.sql.query("DROP TRIGGER sem1_w1_fail ON signups; DROP FUNCTION sem1_w1_fail()");
    }
  });
});
