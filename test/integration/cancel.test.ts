// Cancelling through the application (F-03.03): the page anyone with the link may open (A1, A11, A25), the token
// matched by its hash (A11), the row kept (A12), the cross-site refusal (A8), failures (A22) and logs (A19, A17).
// Bookings are made through the booking form; the mail relay is a test SMTP server from which the link is read.
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { startApp, type TestApp } from "../support/app";
import { addAccount, attempt } from "../support/signIn";
import { startRelay, type TestRelay } from "../support/smtp";

let t: TestApp;
let relay: TestRelay;
let time: typeof import("../../server/time/time.server");
type Member = { id: number; email: string; password: string; name: string };
const members: Member[] = [];

beforeAll(async () => {
  relay = await startRelay();
  t = await startApp({ SMTP_HOST: "127.0.0.1", SMTP_PORT: String(relay.port), SMTP_REQUIRE_TLS: "false", SIGNIN_ADDRESS_LIMIT: "100000" });
  time = await t.load("./server/time/time.server.ts");
  await t.db.sql.query(`INSERT INTO settings (name, value) VALUES ('site_name', 'sem-1-w6 Seminars'), ('contact_email', 'sem-1-w6@example.org'),
    ('mail_from', 'sem-1-w6-staffdev@example.org'), ('timezone', 'Europe/London'), ('waitlist_enabled', '0')`);
  for (let i = 0; i < 3; i++) {
    const m = { email: `sem-1-w6-m${i}@example.org`, password: `sem-1-w6-pass-${i}`, name: `sem-1-w6 Member ${i}` };
    members.push({ ...m, id: await addAccount(t.db, m.email, m.password, m.name) });
  }
}, 120_000);
afterAll(async () => { time?.setClock(undefined); await t?.close(); await relay?.close(); });
beforeEach(async () => {
  await t.db.sql.query("TRUNCATE seminars, signups RESTART IDENTITY");
  relay.received.length = 0;
  at("2026-07-01T09:00:00Z"); // 10:00 in London
});

const at = (iso: string) => time.setClock(() => new Date(iso));
const seminar = async (over: Partial<{ title: string; seminar_date: string; start_time: string; capacity: number }> = {}) => {
  const s = { title: "sem-1-w6 Copyright", seminar_date: "2026-07-10", start_time: "15:00", capacity: 30, ...over };
  const { rows } = await t.db.sql.query(
    "INSERT INTO seminars (title, description, seminar_date, start_time, room, capacity) VALUES ($1, '', $2, $3, 'sem-1-w6 Room', $4) RETURNING id",
    [s.title, s.seminar_date, s.start_time, s.capacity],
  );
  return rows[0].id as number;
};
async function signedIn(m: Member) {
  const agent = request.agent(t.app);
  expect((await attempt(agent, { email: m.email, password: m.password })).status).toBe(302);
  return agent;
}
/** Books the seminar as this member through the form and returns the token of the mailed link. */
async function book(m: Member, number = 1): Promise<string> {
  const before = relay.received.length;
  const res = await (await signedIn(m)).post("/bookings").type("form").send({ seminar: String(number), dietary: "sem-1-w6-note" });
  expect(res.status).toBe(200);
  expect(relay.received.length).toBe(before + 1);
  return /cancel\?token=([A-Za-z0-9_-]+)/.exec(relay.received.at(-1)!.raw)![1]!;
}
const open = (token: string, client = request(t.app)) => client.get(`/cancel?token=${encodeURIComponent(token)}`);
const confirm = (token: string, client: { post(url: string): request.Test } = request(t.app), headers: Record<string, string> = {}) => {
  let req = client.post("/cancel").type("form");
  for (const [k, v] of Object.entries(headers)) req = req.set(k, v);
  return req.send({ token });
};
const bookings = async () => (await t.db.sql.query("SELECT id, name, cancelled_at FROM signups ORDER BY id")).rows;
const placesTaken = async () => (await t.db.sql.query("SELECT count(*)::int AS n FROM signups WHERE cancelled_at IS NULL")).rows[0].n as number;
/** The main part of a page as text: tags removed, white space made single spaces. */
const mainText = (html: string) =>
  (/<main>([\s\S]*)<\/main>/.exec(html)?.[1] ?? "").replace(/<!-- -->/g, "").replace(/<br\/?>|<\/(p|h1|label)>/g, "\n").replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/[ \t]+/g, " ").replace(/ *\n */g, "\n").trim();
const question = (name: string) => `Cancel a place\nCancel the place for ${name} at sem-1-w6 Copyright on Friday 10 July 2026 at 15:00?\nBack to the list`;
const CANCELLED = "Cancel a place\nYour place at sem-1-w6 Copyright has been cancelled. Thank you for letting us know.\nBack to the list";
const NOT_FOUND = "Cancel a place\nThis booking could not be found, or it has already been cancelled.\nBack to the list";
const hasButton = (html: string) => html.includes('value="Yes, cancel my place"');
const title = (html: string) => /<title>([^<]*)<\/title>/.exec(html)?.[1];

describe("[A11] [A25] [S-03.03.01] opening a booking from its link", () => {
  it("[A11] [A1] [A25] shows whose place at which seminar and when, with the button, to anyone who has the link, signed in or not", async () => {
    await seminar();
    const token = await book(members[0]!);
    for (const client of [request(t.app), await signedIn(members[0]!), await signedIn(members[1]!)]) {
      const res = await open(token, client);
      expect(res.status).toBe(200);
      expect(mainText(res.text)).toBe(question("sem-1-w6 Member 0"));
      expect(hasButton(res.text)).toBe(true);
      expect(title(res.text)).toBe("Cancel - sem-1-w6 Seminars");
    }
  });

  it("[A11] [S-03.03.01] shows the name recorded on the booking, not the account's current name", async () => {
    await seminar();
    const token = await book(members[0]!);
    await t.db.sql.query("UPDATE accounts SET name = 'sem-1-w6 Renamed' WHERE id = $1", [members[0]!.id]);
    try {
      expect(mainText((await open(token)).text)).toBe(question("sem-1-w6 Member 0"));
    } finally {
      await t.db.sql.query("UPDATE accounts SET name = $2 WHERE id = $1", [members[0]!.id, members[0]!.name]);
    }
  });

  it("[A12] [S-03.03.01] opening the link, again and again, changes nothing", async () => {
    await seminar();
    const token = await book(members[0]!);
    const before = await bookings();
    for (let i = 0; i < 3; i++) await open(token);
    expect(await bookings()).toEqual(before);
    expect(relay.received).toHaveLength(1);
  });

  it("[A11] the cancel page gives its address, and so the token, to no other site", async () => {
    await seminar();
    const res = await open(await book(members[0]!));
    expect(res.headers["referrer-policy"]).toMatch(/^(no-referrer|same-origin|strict-origin(-when-cross-origin)?)$/);
    expect(res.headers["referrer-policy"]).not.toBe("strict-origin-when-cross-origin");
  });

  it("[A11] [A17] [S-03.03.06] the mailed link with a double slash before the cancel page leads to the page with the token, by a path", async () => {
    await seminar();
    const token = await book(members[0]!);
    const res = await request(t.app).get(`//cancel?token=${token}`);
    expect(res.status).toBe(308);
    expect(res.headers.location).toBe(`/cancel?token=${token}`);
  });
});

describe("[A11] [S-03.03.03] [S-03.03.06] a value that names no active booking", () => {
  it("[A11] a booking number, a guess, the token with letters added or cut, an empty or missing token: not found and no button, opening and confirming alike", async () => {
    await seminar();
    const token = await book(members[0]!);
    for (const value of ["1", "0", "-1", "abc", "", token + "abc", token.slice(0, -1), "A".repeat(43)]) {
      const opened = await open(value);
      expect(mainText(opened.text), JSON.stringify(value)).toBe(NOT_FOUND);
      expect(hasButton(opened.text), JSON.stringify(value)).toBe(false);
      const confirmed = await confirm(value);
      expect(confirmed.status, JSON.stringify(value)).toBe(200);
      expect(mainText(confirmed.text), JSON.stringify(value)).toBe(NOT_FOUND);
    }
    const missing = await request(t.app).get("/cancel");
    expect(mainText(missing.text)).toBe(NOT_FOUND);
    expect(await placesTaken()).toBe(1);
  });

  it("[A11] a confirmation reads the token from the submitted form only, never from the address", async () => {
    await seminar();
    const token = await book(members[0]!);
    const res = await request(t.app).post(`/cancel?token=${token}`).type("form").send({});
    expect(mainText(res.text)).toBe(NOT_FOUND);
    expect(await placesTaken()).toBe(1);
  });

  it("[A11] [S-03.03.03] a booking whose seminar no longer exists is not found, opening and confirming, and stays as it was", async () => {
    await seminar();
    const token = await book(members[0]!);
    await t.db.sql.query("DELETE FROM seminars");
    expect(mainText((await open(token)).text)).toBe(NOT_FOUND);
    expect(mainText((await confirm(token)).text)).toBe(NOT_FOUND);
    expect((await bookings())[0].cancelled_at).toBeNull();
  });
});

describe("[A12] [S-03.03.02] [S-03.03.04] [S-03.03.05] confirming the cancellation", () => {
  it("[A12] [QR-03] [S-03.03.02] cancels the place, thanks the person with no button, keeps the row with the time it was cancelled, and mails nobody", async () => {
    await seminar();
    const token = await book(members[0]!);
    at("2026-07-02T08:30:00Z");
    const res = await confirm(token);
    expect(res.status).toBe(200);
    expect(mainText(res.text)).toBe(CANCELLED);
    expect(hasButton(res.text)).toBe(false);
    expect(title(res.text)).toBe("Cancel - sem-1-w6 Seminars");
    const [row] = await bookings();
    expect(row.name).toBe("sem-1-w6 Member 0");
    expect(new Date(row.cancelled_at).toISOString()).toBe("2026-07-02T08:30:00.000Z");
    expect(relay.received).toHaveLength(1);
  });

  it("[A12] [S-03.03.02] the place is free at once: the list shows one more place left", async () => {
    await seminar({ capacity: 5 });
    const token = await book(members[0]!);
    expect((await request(t.app).get("/")).text).toContain("4 left");
    await confirm(token);
    expect((await request(t.app).get("/")).text).toContain("5 left");
  });

  it("[A12] [S-03.03.03] confirming again finds nothing and keeps the first cancel time", async () => {
    await seminar();
    const token = await book(members[0]!);
    at("2026-07-02T08:30:00Z");
    await confirm(token);
    at("2026-07-03T08:30:00Z");
    const again = await confirm(token);
    expect(mainText(again.text)).toBe(NOT_FOUND);
    expect(mainText((await open(token)).text)).toBe(NOT_FOUND);
    expect(new Date((await bookings())[0].cancelled_at).toISOString()).toBe("2026-07-02T08:30:00.000Z");
  });

  it("[A12] [S-03.03.04] a booking can be cancelled after booking has closed, on the day and after the seminar", async () => {
    await seminar({ seminar_date: "2026-07-10" });
    const token = await book(members[0]!);
    for (const moment of ["2026-07-09T17:00:00Z", "2026-07-10T09:00:00Z"]) {
      at(moment);
      expect(mainText((await open(token)).text), moment).toBe(question("sem-1-w6 Member 0"));
    }
    at("2026-08-01T09:00:00Z");
    expect(mainText((await confirm(token)).text)).toBe(CANCELLED);
    expect((await bookings())[0].cancelled_at).not.toBeNull();
  });

  it("[A12] [S-03.03.05] after cancelling, the member books again with a new link; the old link stays not found", async () => {
    await seminar();
    const first = await book(members[0]!);
    await confirm(first);
    const second = await book(members[0]!);
    expect(second).not.toBe(first);
    expect(mainText((await open(first)).text)).toBe(NOT_FOUND);
    expect(mainText((await open(second)).text)).toBe(question("sem-1-w6 Member 0"));
    await confirm(second);
    expect(mainText((await confirm(first)).text)).toBe(NOT_FOUND);
    expect((await bookings()).map((b) => b.cancelled_at !== null)).toEqual([true, true]);
  });
});

describe("[A8] [S-03.03.02] a cancel form sent from another site", () => {
  it("[A8] is refused with 403 and cancels nothing, as a page and as a data request", async () => {
    await seminar();
    const token = await book(members[0]!);
    for (const [path, headers] of [
      ["/cancel", { Origin: "http://localhost:8481" }],
      ["/cancel", { Origin: "null" }],
      ["/cancel", { "Sec-Fetch-Site": "cross-site" }],
      ["/cancel", { "Sec-Fetch-Site": "same-site" }],
      ["/cancel.data", { Origin: "http://evil.example" }],
    ] as const) {
      const res = await request(t.app).post(path).type("form").set(headers).send({ token });
      expect(res.status, JSON.stringify(headers)).toBe(403);
      expect(res.text, JSON.stringify(headers)).not.toContain("cancelled");
    }
    expect(await placesTaken()).toBe(1);
  });

  it("[A8] a submission with neither header, as an old browser sends, is accepted", async () => {
    await seminar();
    const token = await book(members[0]!);
    expect(mainText((await confirm(token)).text)).toBe(CANCELLED);
  });
});

describe("[A22] [A19] [A17] failures and logs", () => {
  it("[A22] a failure while cancelling gives the error page with status 500 and leaves the booking active", async () => {
    await seminar();
    const token = await book(members[0]!);
    await t.db.sql.query(`CREATE FUNCTION sem1_w6_refuse() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'sem-1-w6 refused'; END $$`);
    await t.db.sql.query("CREATE TRIGGER sem1_w6_refuse BEFORE UPDATE ON signups FOR EACH ROW EXECUTE FUNCTION sem1_w6_refuse()");
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      const res = await confirm(token);
      expect(res.status).toBe(500);
      expect(res.text).not.toContain("has been cancelled");
    } finally {
      errors.mockRestore();
      await t.db.sql.query("DROP TRIGGER sem1_w6_refuse ON signups");
      await t.db.sql.query("DROP FUNCTION sem1_w6_refuse()");
    }
    expect((await bookings())[0].cancelled_at).toBeNull();
    expect(mainText((await open(token)).text)).toBe(question("sem-1-w6 Member 0"));
  });

  it("[A19] [QR-08] writes no token to the log while opening and cancelling", async () => {
    await seminar();
    const token = await book(members[0]!);
    const lines: string[] = [];
    const capture = (...a: unknown[]) => void lines.push(a.join(" "));
    const out = vi.spyOn(console, "log").mockImplementation(capture);
    const err = vi.spyOn(console, "error").mockImplementation(capture);
    try {
      await open(token);
      await confirm(token);
      await confirm(token);
    } finally {
      out.mockRestore();
      err.mockRestore();
    }
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.join("\n")).not.toContain(token);
  });

  it("[A17] the cancel page's links are paths, whatever Host the request names", async () => {
    await seminar();
    const token = await book(members[0]!);
    const res = await open(token).set("Host", "evil.example").set("X-Forwarded-Host", "evil.example");
    expect(res.text).not.toContain("evil.example");
    expect(res.text).toContain('action="/cancel"');
  });
});
