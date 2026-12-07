// The list of upcoming seminars at / (F-02.01): which seminars, in what order, with what places (A26, A27).
import { randomBytes } from "node:crypto";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { startApp, type TestApp } from "../support/app";

let t: TestApp;
let time: typeof import("../../server/time/time.server");
beforeAll(async () => {
  t = await startApp();
  time = await t.load("./server/time/time.server.ts");
  await t.db.sql.query(`INSERT INTO settings (name, value) VALUES
    ('site_name', 'sem-1-w2 Seminars'), ('contact_email', 'sem-1-w2@example.org'), ('timezone', 'Europe/London')`);
}, 60_000);
afterAll(async () => { time?.setClock(undefined); await t?.close(); });
beforeEach(async () => { await t.db.sql.query("TRUNCATE seminars, signups RESTART IDENTITY"); });

const seminar = (title: string, date: string, capacity = 20, time = "10:00", room = "sem-1-w2 Room") =>
  t.db.sql.query("INSERT INTO seminars (title, seminar_date, start_time, room, capacity) VALUES ($1, $2, $3, $4, $5) RETURNING id", [title, date, time, room, capacity])
    .then((r) => r.rows[0].id as number);
const bookings = async (seminarId: number, active: number, cancelled = 0) => {
  for (let i = 0; i < active + cancelled; i++) {
    await t.db.sql.query(
      "INSERT INTO signups (seminar_id, account_id, name, cancel_token_hash, created_at, cancelled_at) VALUES ($1, $2, 'sem-1-w2', $3, now(), $4)",
      [seminarId, 1000 + i, randomBytes(32), i >= active ? new Date(0) : null],
    );
  }
};

/** The list's rows as text cells, from the server's HTML. */
async function rows(): Promise<string[][]> {
  const res = await request(t.app).get("/");
  expect(res.status).toBe(200);
  const tbody = res.text.match(/<tbody>([\s\S]*?)<\/tbody>/)?.[1] ?? "";
  return [...tbody.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map((m) =>
    [...m[1]!.matchAll(/<td>([\s\S]*?)<\/td>/g)].map((c) => c[1]!.replace(/<!-- -->/g, "").replace(/<[^>]+>/g, "")),
  );
}
const at = (iso: string) => time.setClock(() => new Date(iso));

describe("[S-02.01.01] [A26] which seminars are listed", () => {
  it("[A26] [QR-01] lists from today in the site zone: just after midnight in London (still yesterday in UTC), yesterday's seminar is gone", async () => {
    await seminar("sem-1-w2 Yesterday", "2026-07-01");
    await seminar("sem-1-w2 Today", "2026-07-02");
    at("2026-07-01T23:30:00Z"); // 00:30 on 2 July in London
    expect((await rows()).map((r) => r[2])).toEqual(["sem-1-w2 Today"]);
    at("2026-07-01T22:30:00Z"); // 23:30 on 1 July in London
    expect((await rows()).map((r) => r[2])).toEqual(["sem-1-w2 Yesterday", "sem-1-w2 Today"]);
  });

  it("[A26] [A27] follows the timezone setting, changed by SQL, on the next request", async () => {
    await seminar("sem-1-w2 Yesterday", "2026-07-01");
    at("2026-07-01T23:30:00Z");
    expect((await rows()).map((r) => r[2])).toEqual([]);
    await t.db.sql.query("UPDATE settings SET value = 'UTC' WHERE name = 'timezone'");
    try {
      expect((await rows()).map((r) => r[2])).toEqual(["sem-1-w2 Yesterday"]);
    } finally {
      await t.db.sql.query("UPDATE settings SET value = 'Europe/London' WHERE name = 'timezone'");
    }
  });
});

describe("[A26] [A37] the list's today is the domain's", () => {
  it("[A26] [A37] listSeminars takes the settings and finds today in their zone, so no page derives the zone", async () => {
    const list = await t.load<typeof import("../../server/seminars/list.server")>("./server/seminars/list.server.ts");
    await seminar("sem-1-g5 Yesterday", "2026-07-01");
    at("2026-07-01T23:30:00Z"); // 00:30 on 2 July in London, still 1 July in UTC
    const settings = { siteName: "", contactEmail: "", mailFrom: "", waitlistEnabled: "", timezone: "UTC" };
    expect((await list.listSeminars(settings)).map((s) => s.title)).toEqual(["sem-1-g5 Yesterday"]);
    expect((await list.listSeminars({ ...settings, timezone: "Europe/London" })).map((s) => s.title)).toEqual([]);
    expect((await list.listSeminars({ ...settings, timezone: null })).map((s) => s.title)).toEqual([]);
  });
});

describe("[S-02.01.02] order of the list", () => {
  it("orders by date, then by title in byte order: capitals before lower case, accented letters after z", async () => {
    at("2026-07-01T09:00:00Z");
    await seminar("sem-1-w2 zebra", "2026-07-05", 20, "09:00");
    await seminar("sem-1-w2 Éclair", "2026-07-05", 20, "08:00");
    await seminar("sem-1-w2 Zebra", "2026-07-05", 20, "11:00");
    await seminar("sem-1-w2 apple", "2026-07-05", 20, "07:00");
    await seminar("sem-1-w2 Later", "2026-07-06", 20, "06:00");
    await seminar("sem-1-w2 Earlier", "2026-07-04", 20, "23:00");
    expect((await rows()).map((r) => r[2])).toEqual([
      "sem-1-w2 Earlier", "sem-1-w2 Zebra", "sem-1-w2 apple", "sem-1-w2 zebra", "sem-1-w2 Éclair", "sem-1-w2 Later",
    ]);
  });
});

describe("[S-02.01.04] places left or Full", () => {
  it("shows '<n> left' below the capacity, '1 left', and 'Full' at or over it; cancelled bookings do not count", async () => {
    at("2026-07-01T09:00:00Z");
    const ids = [
      await seminar("sem-1-w2 a", "2026-07-05", 3),
      await seminar("sem-1-w2 b", "2026-07-05", 3),
      await seminar("sem-1-w2 c", "2026-07-05", 3),
      await seminar("sem-1-w2 d", "2026-07-05", 3),
      await seminar("sem-1-w2 e", "2026-07-05", 0),
    ];
    await bookings(ids[0]!, 0, 2);
    await bookings(ids[1]!, 2, 1);
    await bookings(ids[2]!, 3);
    await bookings(ids[3]!, 4);
    expect((await rows()).map((r) => r[4])).toEqual(["3 left", "1 left", "Full", "Full", "Full"]);
  });
});

describe("[S-02.01.03] [S-02.01.05] what each row shows", () => {
  it("shows the date as the list writes it, time, title and room as stored, and a Sign up link to the seminar's booking page", async () => {
    at("2026-07-01T09:00:00Z");
    const id = await seminar("sem-1-w2 <b>Bold</b> & Co", "2026-12-14", 20, "after lunch", "");
    const res = await request(t.app).get("/");
    expect(await rows()).toEqual([["Mon 14 Dec 2026", "after lunch", "sem-1-w2 <b>Bold</b> & Co", "", "20 left", "Sign up"]].map((r) =>
      r.map((c) => c.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"))));
    expect(res.text).toContain(`<a href="/seminars/${id}">Sign up</a>`);
    expect(res.text).toMatch(/<title>Seminars - sem-1-w2 Seminars<\/title>/);
    expect(res.text).toContain("<h1>Upcoming seminars</h1>");
  });
});

describe("[S-02.01.06] no seminars coming", () => {
  it("says 'There are no seminars planned at the moment.' and shows no table, with no seminars or only past ones", async () => {
    at("2026-07-01T09:00:00Z");
    for (const setup of [async () => undefined, async () => { await seminar("sem-1-w2 Past", "2026-06-30"); }]) {
      await setup();
      const res = await request(t.app).get("/");
      expect(res.status).toBe(200);
      expect(res.text).toContain("<p>There are no seminars planned at the moment.</p>");
      expect(res.text).not.toContain("<table");
    }
  });
});
