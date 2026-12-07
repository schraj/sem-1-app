// Booking through the application (F-03.01, F-03.02): sign-in first (A1), the page (A25, A26), the rules under the
// seminar's lock (A9, A10), what is stored (A11, A13), the mail (A17, A29), failures (A22, A23) and logs (A19).
// The mail relay is a test SMTP server; the closing hour is set to 9 to show the configured hour is the one used.
import { createHash } from "node:crypto";
import pg from "pg";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { startApp, type TestApp } from "../support/app";
import { addAccount, attempt, signedInName } from "../support/signIn";
import { startRelay, type TestRelay } from "../support/smtp";

let t: TestApp;
let relay: TestRelay;
let time: typeof import("../../server/time/time.server");
type Member = { id: number; email: string; password: string; name: string };
const members: Member[] = [];
const SENDER = "sem-1-w5 Staff Development <sem-1-w5-staffdev@example.org>";

beforeAll(async () => {
  relay = await startRelay();
  t = await startApp({ SMTP_HOST: "127.0.0.1", SMTP_PORT: String(relay.port), SMTP_REQUIRE_TLS: "false", SIGNUP_CLOSE_HOUR: "9", SIGNIN_ADDRESS_LIMIT: "100000" });
  time = await t.load("./server/time/time.server.ts");
  await t.db.sql.query(`INSERT INTO settings (name, value) VALUES ('site_name', 'sem-1-w5 Seminars'), ('contact_email', 'sem-1-w5@example.org'),
    ('mail_from', $1), ('timezone', 'Europe/London'), ('waitlist_enabled', '0')`, [SENDER]);
  for (let i = 0; i < 14; i++) {
    const m = { email: `sem-1-w5-m${i}@example.org`, password: `sem-1-w5-pass-${i}`, name: `sem-1-w5 Member ${i}` };
    members.push({ ...m, id: await addAccount(t.db, m.email, m.password, m.name) });
  }
  await t.db.sql.query("UPDATE accounts SET active = false WHERE id = $1", [members[13]!.id]);
}, 120_000);
afterAll(async () => { time?.setClock(undefined); await t?.close(); await relay?.close(); });
beforeEach(async () => {
  await t.db.sql.query("TRUNCATE seminars, signups RESTART IDENTITY");
  await t.db.sql.query("UPDATE settings SET value = '0' WHERE name = 'waitlist_enabled'");
  await t.db.sql.query("UPDATE settings SET value = $1 WHERE name = 'mail_from'", [SENDER]);
  relay.received.length = 0;
  relay.refuseRecipients(false);
  at("2026-07-01T09:00:00Z"); // 10:00 in London
});

const at = (iso: string) => time.setClock(() => new Date(iso));
const seminar = async (over: Partial<{ title: string; description: string; seminar_date: string; start_time: string; room: string; capacity: number }> = {}) => {
  const s = { title: "sem-1-w5 Copyright", description: "What you can put online.", seminar_date: "2026-07-10", start_time: "15:00", room: "sem-1-w5 Room", capacity: 30, ...over };
  const { rows } = await t.db.sql.query(
    "INSERT INTO seminars (title, description, seminar_date, start_time, room, capacity) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id",
    [s.title, s.description, s.seminar_date, s.start_time, s.room, s.capacity],
  );
  return rows[0].id as number;
};
async function signedIn(m: Member) {
  const agent = request.agent(t.app);
  const res = await attempt(agent, { email: m.email, password: m.password });
  expect(res.status).toBe(302);
  return agent;
}
const submit = (client: { post(url: string): request.Test }, number: number | string, dietary = "", headers: Record<string, string> = {}) => {
  let req = client.post("/bookings").type("form");
  for (const [k, v] of Object.entries(headers)) req = req.set(k, v);
  return req.send({ seminar: String(number), dietary });
};
const rows = async () => (await t.db.sql.query("SELECT * FROM signups ORDER BY id")).rows;
/** The main part of a page as text: tags removed, white space made single spaces. */
const mainText = (html: string) =>
  (/<main>([\s\S]*)<\/main>/.exec(html)?.[1] ?? "").replace(/<!-- -->/g, "").replace(/<br\/?>|<\/(p|h1|label)>/g, "\n").replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/[ \t]+/g, " ").replace(/ *\n */g, "\n").trim();
const booked = (email: string) => `Thank you, your place is booked. A confirmation has been sent to ${email}.`;
/** The page when the relay did not take the confirmation (the owner's decision, D-21). */
const notSent = (email: string) => `Thank you, your place is booked. The confirmation could not be sent to ${email}.`;
const DUPLICATE = "You already have a place on this seminar.";
const FULL = "Sorry, this seminar is full.";
const CLOSED = "Sign-up for this seminar has closed.";
const tokenOf = (raw: string) => /cancel\?token=([A-Za-z0-9_-]+)/.exec(raw)![1]!;

describe("[A1] [S-03.01.01] booking needs a signed-in member of staff", () => {
  it("[A1] sends a visitor who opens any booking page to sign in, with that page as the destination", async () => {
    await seminar();
    for (const [path, next] of [["/seminars/1", "%2Fseminars%2F1"], ["/seminars/999", "%2Fseminars%2F999"], ["/seminars/abc", "%2Fseminars%2Fabc"], ["/seminars", "%2Fseminars"], ["/seminars/1?x=a+b", "%2Fseminars%2F1%3Fx%3Da%2Bb"]] as const) {
      const res = await request(t.app).get(path);
      expect(res.status, path).toBe(302);
      expect(res.headers.location, path).toBe(`/sign-in?next=${next}`);
    }
  });

  it("[A1] [S-03.01.13] refuses a submission without a session before anything else: sign-in with /bookings as the destination, nothing booked, no mail", async () => {
    await seminar();
    const res = await submit(request(t.app), 1, "sem-1-w5 note");
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe("/sign-in?next=%2Fbookings");
    expect(await rows()).toEqual([]);
    expect(relay.received).toEqual([]);
  });

  it("[A1] answers without reading the seminar: a submission without a session is not held up by a lock on the seminar", async () => {
    await seminar();
    const holder = new pg.Client({ connectionString: t.db.url });
    await holder.connect();
    try {
      await holder.query("BEGIN");
      await holder.query("SELECT 1 FROM seminars WHERE id = 1 FOR UPDATE");
      const started = performance.now();
      const res = await submit(request(t.app), 1);
      expect(res.headers.location).toBe("/sign-in?next=%2Fbookings");
      expect(performance.now() - started).toBeLessThan(2000);
    } finally {
      await holder.query("ROLLBACK");
      await holder.end();
    }
  });

  it("[A1] refuses the data requests alike, with the page's own address as the destination", async () => {
    await seminar();
    for (const [method, path, next] of [
      ["get", "/seminars/1.data", "/seminars/1"],
      ["get", "/seminars/1.data?_routes=routes%2Fseminar", "/seminars/1"],
      ["post", "/bookings.data", "/bookings"],
      ["post", "/bookings.data?_routes=routes%2Fbookings", "/bookings"],
      ["get", "/seminars/1/_.data", "/seminars/1/"],
      ["get", "/seminars/1.data?%zz=1", "/seminars/1?%25zz=1"],
    ] as const) {
      const res = await request(t.app)[method](path).type("form").send({ seminar: "1" });
      expect(res.status, path).not.toBe(200);
      // The redirect's whole target, wherever React Router's data answer carries it.
      const targets = [res.headers.location, res.headers["x-remix-redirect"], ...(res.text.match(/"\/sign-in\?[^"]*"/g) ?? []).map((s) => JSON.parse(s) as string)].filter(Boolean);
      expect(targets, path).toEqual([`/sign-in?next=${encodeURIComponent(next)}`]);
    }
    expect(await rows()).toEqual([]);
    expect(relay.received).toEqual([]);
  });

  it("[A1] [S-03.01.01] after signing in from there, the visitor is sent back to the booking page asked for", async () => {
    await seminar();
    const agent = request.agent(t.app);
    const page = await agent.get("/seminars/1");
    const res = await attempt(agent, { email: members[0]!.email, password: members[0]!.password }, { url: page.headers.location });
    expect(res.headers.location).toBe("/seminars/1");
    expect(mainText((await agent.get("/seminars/1")).text)).toContain("Name: sem-1-w5 Member 0");
  });

  it("[A1] [S-03.01.13] after signing in from a refused submission, the person lands on the list", async () => {
    const agent = request.agent(t.app);
    const res = await attempt(agent, { email: members[0]!.email, password: members[0]!.password }, { url: "/sign-in?next=%2Fbookings" });
    expect(res.headers.location).toBe("/bookings");
    const after = await agent.get("/bookings");
    expect(after.status).toBe(302);
    expect(after.headers.location).toBe("/");
  });

  it("[A1] [S-03.01.01] an account marked inactive books like any other, and a booking is always for the signed-in account", async () => {
    await seminar();
    const inactive = members[13]!;
    const res = await submit(await signedIn(inactive), 1, "", { "X-Account": String(members[0]!.id) });
    expect(mainText(res.text)).toContain(booked(inactive.email));
    expect((await rows()).map((r) => r.account_id)).toEqual([inactive.id]);
  });
});

describe("[A25] [S-03.01.02] booking page for an unknown seminar", () => {
  it("[A25] sends a signed-in member to the list for no number, 0, text, a number no seminar has, and a submission naming none", async () => {
    await seminar();
    const agent = await signedIn(members[0]!);
    for (const path of ["/seminars", "/seminars/", "/seminars/0", "/seminars/x", "/seminars/999", "/seminars/-1", "/seminars/99999999999", "/bookings"]) {
      const res = await agent.get(path);
      expect(res.status, path).toBe(302);
      expect(res.headers.location, path).toBe("/");
    }
    for (const n of ["", "0", "x", "999"]) {
      const res = await submit(agent, n);
      expect(res.status, n).toBe(302);
      expect(res.headers.location, n).toBe("/");
    }
    expect(await rows()).toEqual([]);
  });

  it("[A25] reads the number by its leading digits: 1abc opens seminar 1, in the address and in the form", async () => {
    await seminar();
    const agent = await signedIn(members[0]!);
    expect(mainText((await agent.get("/seminars/1abc")).text)).toMatch(/^sem-1-w5 Copyright/);
    expect(mainText((await submit(agent, "1abc")).text)).toContain(booked(members[0]!.email));
  });
});

describe("[A25] [A26] [S-03.01.03] [S-03.01.04] the booking page", () => {
  it("[A25] [A26] shows the title, '<long date> at <time>, <room>', the description, the member's name, the empty field, Sign up and the closing hour", async () => {
    await seminar();
    const res = await (await signedIn(members[0]!)).get("/seminars/1");
    expect(res.status).toBe(200);
    expect(res.text).toContain("<title>Sign up - sem-1-w5 Seminars</title>");
    expect(mainText(res.text).split("\n").map((l) => l.trim()).filter(Boolean)).toEqual([
      "sem-1-w5 Copyright",
      "Friday 10 July 2026 at 15:00, sem-1-w5 Room",
      "What you can put online.",
      "Name: sem-1-w5 Member 0",
      "Dietary needs (optional)",
      "Sign-up closes at 9:00 the day before.",
    ]);
    expect(res.text).toMatch(/<label>Dietary needs \(optional\)<br\/><textarea name="dietary" rows="3" cols="50"><\/textarea><\/label>/);
    const form = /<form[^>]*>/.exec(res.text)![0];
    expect(form).toContain('action="/bookings"');
    expect(form).toContain('method="post"');
    expect(res.text).toMatch(/<input type="hidden" name="seminar" value="1"\/>/);
    expect(res.text).toContain('<input type="submit" value="Sign up"/>');
  });

  it("[A25] shows the description with its line breaks, and its markup as text", async () => {
    await seminar({ description: "Line one\r\nLine <b>two</b>\nthree" });
    const res = await (await signedIn(members[0]!)).get("/seminars/1");
    expect(mainText(res.text).split("\n").slice(2, 5).map((l) => l.trim())).toEqual(["Line one", "Line <b>two</b>", "three"]);
    expect(res.text).toContain("Line &lt;b&gt;two&lt;/b&gt;");
    expect(res.text.match(/<br\/>/g)?.length).toBe(3); // two in the description, one in the field's label
  });

  it("[A25] shows nothing in the description's place when it is empty or '0'", async () => {
    await seminar({ description: "" });
    await seminar({ description: "0" });
    const agent = await signedIn(members[0]!);
    for (const n of [1, 2]) {
      const lines = mainText((await agent.get(`/seminars/${n}`)).text).split("\n").map((l) => l.trim()).filter(Boolean);
      expect(lines.slice(0, 3), String(n)).toEqual(["sem-1-w5 Copyright", "Friday 10 July 2026 at 15:00, sem-1-w5 Room", "Name: sem-1-w5 Member 0"]);
    }
  });

  it("[A25] [S-03.01.04] shows the account's name as recorded now, which can differ from the one at the top of the page", async () => {
    await seminar();
    const agent = await signedIn(members[1]!);
    await t.db.sql.query("UPDATE accounts SET name = 'sem-1-w5 Renamed' WHERE id = $1", [members[1]!.id]);
    try {
      const res = await agent.get("/seminars/1");
      expect(mainText(res.text)).toContain("Name: sem-1-w5 Renamed");
      expect(signedInName(res.text)).toBe("sem-1-w5 Member 1");
    } finally {
      await t.db.sql.query("UPDATE accounts SET name = 'sem-1-w5 Member 1' WHERE id = $1", [members[1]!.id]);
    }
  });

  it("[A25] [A22] for an account removed by SQL while signed in, shows an empty name as legacy does; a submission gets the error page and stores nothing", async () => {
    await seminar();
    const gone = { email: "sem-1-w5-gone@example.org", password: "sem-1-w5-gone-pass", name: "sem-1-w5 Gone" };
    const id = await addAccount(t.db, gone.email, gone.password, gone.name);
    const agent = await signedIn({ ...gone, id });
    await t.db.sql.query("DELETE FROM accounts WHERE id = $1", [id]);
    expect(mainText((await agent.get("/seminars/1")).text)).toContain("Name:\nDietary needs (optional)");
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      expect((await submit(agent, 1)).status).toBe(500);
    } finally {
      errors.mockRestore();
    }
    expect(await rows()).toEqual([]);
    expect(relay.received).toEqual([]);
  });

  it("[A25] [S-03.01.03] opening the page books nothing and shows neither the places left nor an existing place", async () => {
    await seminar({ capacity: 1 });
    const agent = await signedIn(members[0]!);
    await submit(agent, 1);
    relay.received.length = 0;
    const text = mainText((await agent.get("/seminars/1")).text);
    expect(text).not.toMatch(/left|Full|already/);
    expect((await rows()).length).toBe(1);
    expect(relay.received).toEqual([]);
  });
});

describe("[A26] [A10] [S-03.01.05] booking closes at the configured hour the day before", () => {
  // The seminar is on Friday 10 July 2026; the closing hour is 9, so booking closes at 09:00 BST (08:00 UTC) on 9 July.
  it("[A26] [QR-01] is open until the closing instant and closed from it on, for the page and for a submission", async () => {
    await seminar();
    const agent = await signedIn(members[0]!);
    at("2026-07-09T07:59:59Z");
    expect(mainText((await agent.get("/seminars/1")).text)).toContain("Sign-up closes at 9:00 the day before.");
    at("2026-07-09T08:00:00Z");
    const page = await agent.get("/seminars/1");
    expect(page.status).toBe(200);
    const lines = mainText(page.text).split("\n").map((l) => l.trim()).filter(Boolean);
    expect(lines).toEqual(["sem-1-w5 Copyright", "Friday 10 July 2026 at 15:00, sem-1-w5 Room", "What you can put online.", CLOSED, "Back to the list"]);
    expect(page.text).not.toContain("<form");
    const res = await submit(agent, 1, "sem-1-w5 late");
    expect(res.status).toBe(200);
    expect(mainText(res.text)).toContain(CLOSED);
    expect(res.text).toContain("<title>Sign up - sem-1-w5 Seminars</title>");
    expect(await rows()).toEqual([]);
    expect(relay.received).toEqual([]);
  });

  it("[A10] [A26] judges closing with the time read after the seminar's lock is granted", async () => {
    await seminar();
    const agent = await signedIn(members[0]!);
    at("2026-07-09T07:59:00Z");
    const holder = new pg.Client({ connectionString: t.db.url });
    await holder.connect();
    try {
      await holder.query("BEGIN");
      await holder.query("SELECT 1 FROM seminars WHERE id = 1 FOR UPDATE");
      const pending = submit(agent, 1);
      await new Promise((r) => setTimeout(r, 300));
      at("2026-07-09T08:00:01Z");
      await holder.query("COMMIT");
      expect(mainText((await pending).text)).toContain(CLOSED);
    } finally {
      await holder.end();
    }
    expect(await rows()).toEqual([]);
  });

  it("[A26] a seminar dated in the past is closed, not unknown", async () => {
    await seminar({ seminar_date: "2026-06-01" });
    expect(mainText((await (await signedIn(members[0]!)).get("/seminars/1")).text)).toContain(CLOSED);
  });
});

describe("[A13] [A11] [S-03.01.07] [S-03.01.11] what an accepted booking stores and shows", () => {
  it("[A11] [A13] [QR-04] stores the seminar, the account, its name now, the trimmed and cut note, the time and only the token's hash", async () => {
    await seminar();
    const m = members[2]!;
    const agent = await signedIn(m);
    await t.db.sql.query("UPDATE accounts SET name = 'sem-1-w5 Name Now' WHERE id = $1", [m.id]);
    try {
      at("2026-07-02T11:22:33Z");
      const res = await submit(agent, 1, `  \n${"é".repeat(150)} \t`);
      expect(res.status).toBe(200);
      expect(res.headers.location).toBeUndefined();
      const [row, ...more] = await rows();
      expect(more).toEqual([]);
      const token = tokenOf(relay.received[0]!.raw);
      expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
      expect(row).toMatchObject({ seminar_id: 1, account_id: m.id, name: "sem-1-w5 Name Now", dietary: "é".repeat(100), created_at: new Date("2026-07-02T11:22:33Z"), cancelled_at: null });
      expect(Buffer.from(row.cancel_token_hash)).toEqual(createHash("sha256").update(token).digest());
      expect(JSON.stringify(row)).not.toContain(token);
    } finally {
      await t.db.sql.query("UPDATE accounts SET name = $2 WHERE id = $1", [m.id, m.name]);
    }
  });

  it("[A13] cuts a note back to the last whole character within 200 bytes (B-14 fixed)", async () => {
    await seminar();
    await submit(await signedIn(members[0]!), 1, `a${"é".repeat(100)}`);
    expect((await rows())[0].dietary).toBe(`a${"é".repeat(99)}`);
  });

  it("[A25] [S-03.01.11] answers with the result page itself: the details, the confirmation sentence, Back to the list, no form; the note shown nowhere", async () => {
    await seminar();
    const m = members[0]!;
    const res = await submit(await signedIn(m), 1, "sem-1-w5-secret-note");
    expect(res.status).toBe(200);
    expect(res.text).toContain("<title>Sign up - sem-1-w5 Seminars</title>");
    const lines = mainText(res.text).split("\n").map((l) => l.trim()).filter(Boolean);
    expect(lines).toEqual(["sem-1-w5 Copyright", "Friday 10 July 2026 at 15:00, sem-1-w5 Room", "What you can put online.", booked(m.email), "Back to the list"]);
    expect(res.text).not.toContain("<form");
    expect(res.text).toContain('<a href="/">Back to the list</a>');
    expect(res.text).not.toContain("sem-1-w5-secret-note");
    expect(relay.received[0]!.raw).not.toContain("sem-1-w5-secret-note");
  });

  it("[A13] [S-03.01.07] books a note with a NUL character inside it, as legacy does, and stores it without the NUL", async () => {
    await seminar();
    const res = await submit(await signedIn(members[0]!), 1, "sem-1-g2 a\0b");
    expect(res.status).toBe(200);
    expect(mainText(res.text)).toContain(booked(members[0]!.email));
    expect((await rows())[0].dietary).toBe("sem-1-g2 ab");
  });

  it("[A13] [S-03.01.07] accepts an empty note", async () => {
    await seminar();
    expect(mainText((await submit(await signedIn(members[0]!), 1, "")).text)).toContain(booked(members[0]!.email));
    expect((await rows())[0].dietary).toBe("");
  });
});

describe("[A9] [A10] [S-03.01.08] one active place per person", () => {
  it("[A9] refuses a second booking with the duplicate message and the form again, empty; no mail", async () => {
    await seminar();
    const agent = await signedIn(members[0]!);
    await submit(agent, 1);
    relay.received.length = 0;
    const res = await submit(agent, 1, "sem-1-w5 second");
    expect(res.status).toBe(200);
    const lines = mainText(res.text).split("\n").map((l) => l.trim()).filter(Boolean);
    expect(lines).toEqual(["sem-1-w5 Copyright", "Friday 10 July 2026 at 15:00, sem-1-w5 Room", "What you can put online.", DUPLICATE, "Name: sem-1-w5 Member 0", "Dietary needs (optional)", "Sign-up closes at 9:00 the day before."]);
    expect(res.text).toContain('<textarea name="dietary" rows="3" cols="50"></textarea>');
    expect((await rows()).length).toBe(1);
    expect(relay.received).toEqual([]);
  });

  it("[A9] [A12] a cancelled booking does not count: the member can book again, and the cancelled one stays stored", async () => {
    await seminar();
    const agent = await signedIn(members[0]!);
    await submit(agent, 1);
    await t.db.sql.query("UPDATE signups SET cancelled_at = now()");
    expect(mainText((await submit(agent, 1)).text)).toContain(booked(members[0]!.email));
    expect((await rows()).map((r) => r.cancelled_at === null)).toEqual([false, true]);
  });

  it("[A10] checks for a duplicate before the capacity: a member with a place on a full seminar gets the duplicate message", async () => {
    await seminar({ capacity: 1 });
    await submit(await signedIn(members[0]!), 1);
    expect(mainText((await submit(await signedIn(members[1]!), 1)).text)).toContain(FULL);
    expect((await rows()).length).toBe(1);
    const text = mainText((await submit(await signedIn(members[0]!), 1)).text);
    expect(text).toContain(DUPLICATE);
    expect(text).not.toContain(FULL);
  });

  it("[A9] [QR-09] [S-03.01.12] ten simultaneous submissions from two sessions of one member give one booking and one mail", async () => {
    await seminar();
    const sessions = [await signedIn(members[3]!), await signedIn(members[3]!)];
    const results = await Promise.all(Array.from({ length: 10 }, (_, i) => submit(sessions[i % 2]!, 1)));
    const texts = results.map((r) => mainText(r.text));
    expect(texts.filter((x) => x.includes(booked(members[3]!.email))).length).toBe(1);
    expect(texts.filter((x) => x.includes(DUPLICATE)).length).toBe(9);
    expect((await rows()).length).toBe(1);
    expect(relay.received.length).toBe(1);
  }, 30_000);

  it("[A9] the database itself refuses a second active booking for one member and seminar", async () => {
    const insert = () => t.db.sql.query("INSERT INTO signups (seminar_id, account_id, name, cancel_token_hash, created_at) VALUES (1, 1, 'sem-1-w5', gen_random_uuid()::text::bytea, now())");
    await insert();
    await expect(insert()).rejects.toMatchObject({ code: "23505", constraint: "signups_one_active_idx" });
  });
});

describe("[A10] [S-03.01.09] [S-03.01.10] the capacity", () => {
  it("[A10] accepts a booking while the active bookings are below the capacity, up to capacity - 1 before it", async () => {
    await seminar({ capacity: 2 });
    expect(mainText((await submit(await signedIn(members[0]!), 1)).text)).toContain(booked(members[0]!.email));
    // One active booking, capacity 2: the last place is still taken.
    expect(mainText((await submit(await signedIn(members[1]!), 1)).text)).toContain(booked(members[1]!.email));
    expect((await rows()).length).toBe(2);
    expect(relay.received.length).toBe(2);
  });

  it("[A10] refuses once the active bookings have reached the capacity, with the full message, the form again and no mail", async () => {
    await seminar({ capacity: 2 });
    for (const m of members.slice(0, 2)) expect(mainText((await submit(await signedIn(m), 1)).text), m.name).toContain(booked(m.email));
    relay.received.length = 0;
    const res = await submit(await signedIn(members[2]!), 1);
    const lines = mainText(res.text).split("\n").map((l) => l.trim()).filter(Boolean);
    expect(lines.slice(3)).toEqual([FULL, "Name: sem-1-w5 Member 2", "Dietary needs (optional)", "Sign-up closes at 9:00 the day before."]);
    expect((await rows()).length).toBe(2);
    expect(relay.received).toEqual([]);
  });

  it("[A10] does not count cancelled bookings", async () => {
    await seminar({ capacity: 1 });
    await submit(await signedIn(members[0]!), 1);
    expect(mainText((await submit(await signedIn(members[1]!), 1)).text)).toContain(FULL);
    await t.db.sql.query("UPDATE signups SET cancelled_at = now() WHERE account_id = $1", [members[0]!.id]);
    expect(mainText((await submit(await signedIn(members[1]!), 1)).text)).toContain(booked(members[1]!.email));
  });

  it("[A10] [QR-10] [S-03.01.12] twelve members booking a seminar of capacity 4 at the same moment take exactly 4 places and get 4 mails", async () => {
    await seminar({ capacity: 4 });
    const agents = await Promise.all(members.slice(0, 12).map(signedIn));
    const texts = (await Promise.all(agents.map((a) => submit(a, 1)))).map((r) => mainText(r.text));
    expect(texts.filter((x) => x.includes("Thank you, your place is booked.")).length).toBe(4);
    expect(texts.filter((x) => x.includes(FULL)).length).toBe(8);
    expect((await rows()).length).toBe(4);
    expect(relay.received.length).toBe(4);
  }, 30_000);

  it("[A10] [A22] [S-03.01.10] with the waiting list switched on, a booking on a seminar at capacity stores nothing, sends no mail and shows the error page with status 500", async () => {
    await seminar({ capacity: 1 });
    await submit(await signedIn(members[0]!), 1);
    relay.received.length = 0;
    await t.db.sql.query("UPDATE settings SET value = '1' WHERE name = 'waitlist_enabled'");
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      const res = await submit(await signedIn(members[1]!), 1, "sem-1-w5 waiting");
      expect(res.status).toBe(500);
      expect(res.text).toContain("<footer>");
      expect(mainText(res.text)).toBe("Error\nSorry, the request could not be completed.");
    } finally {
      errors.mockRestore();
    }
    expect((await rows()).length).toBe(1);
    expect(relay.received).toEqual([]);
    // With the setting off, the same booking is refused as full.
    await t.db.sql.query("UPDATE settings SET value = '0' WHERE name = 'waitlist_enabled'");
    expect(mainText((await submit(await signedIn(members[1]!), 1)).text)).toContain(FULL);
  });

  it("[A10] [A22] [A33] a wait for the seminar's lock longer than 5 seconds ends in the error page, nothing stored; the next booking goes through", async () => {
    await seminar();
    const agent = await signedIn(members[0]!);
    const holder = new pg.Client({ connectionString: t.db.url });
    await holder.connect();
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      await holder.query("BEGIN");
      await holder.query("SELECT 1 FROM seminars WHERE id = 1 FOR UPDATE");
      const started = performance.now();
      const res = await submit(agent, 1);
      const waited = performance.now() - started;
      expect(res.status).toBe(500);
      expect(mainText(res.text)).toContain("Sorry, the request could not be completed.");
      expect(waited).toBeGreaterThan(4900);
      expect(waited).toBeLessThan(8000);
    } finally {
      errors.mockRestore();
      await holder.query("ROLLBACK");
      await holder.end();
    }
    expect(await rows()).toEqual([]);
    expect(mainText((await submit(agent, 1)).text)).toContain(booked(members[0]!.email));
  }, 20_000);
});

describe("[A29] [A17] [S-03.02.01] [S-03.02.02] [S-03.02.03] [S-03.02.05] the confirmation mail", () => {
  it("[A29] [QR-13] sends one mail per accepted booking, to the member only, as legacy composes it, with the configured sender", async () => {
    await seminar();
    const m = members[4]!;
    await submit(await signedIn(m), 1, "sem-1-w5 no nuts");
    expect(relay.received.length).toBe(1);
    const [mail] = relay.received;
    const token = tokenOf(mail!.raw);
    expect(mail!.to).toEqual([m.email]);
    expect(mail!.from).toBe("sem-1-w5-staffdev@example.org");
    expect(mail!.raw).toBe(
      `To: ${m.email}\r\nSubject: Your place at: sem-1-w5 Copyright\r\nFrom: ${SENDER}\r\nContent-Type: text/plain; charset=utf-8\r\n\r\n` +
        `Dear ${m.name},\r\n\r\nThank you for signing up. Your place is booked:\r\n\r\n  sem-1-w5 Copyright\r\n  Friday 10 July 2026 at 15:00\r\n  sem-1-w5 Room\r\n\r\n` +
        `If you can no longer come, please cancel so that someone else can have the place:\r\nhttp://localhost:3000//cancel?token=${token}\r\n\r\nStaff Development\r\n\r\n`,
    );
  });

  it("[A17] [QR-17] builds the cancel link from the configured site address whatever the request's Host or X-Forwarded-Host", async () => {
    await seminar();
    await submit(await signedIn(members[0]!), 1, "", { Host: "evil.example", "X-Forwarded-Host": "evil.example", "X-Forwarded-Proto": "https" });
    expect(relay.received[0]!.raw).toContain("\r\nhttp://localhost:3000//cancel?token=");
    expect(relay.received[0]!.raw).not.toContain("evil");
  });

  it("[A29] [QR-13] sends a non-ASCII title as UTF-8 in the subject and body, labelled charset=utf-8", async () => {
    await seminar({ title: "sem-1-w5 Café – Ethik ünïcode" });
    await submit(await signedIn(members[0]!), 1);
    const raw = relay.received[0]!.raw;
    expect(raw).toContain("\r\nSubject: Your place at: sem-1-w5 Café – Ethik ünïcode\r\n");
    expect(raw).toContain("\r\nContent-Type: text/plain; charset=utf-8\r\n");
    expect(raw).toContain("\r\n  sem-1-w5 Café – Ethik ünïcode\r\n");
  });

  it("[A29] [A27] reads the sender setting on the request: a change by SQL applies to the next mail, its control characters made spaces", async () => {
    await seminar();
    await t.db.sql.query("UPDATE settings SET value = $1 WHERE name = 'mail_from'", ["sem-1-w5 Other\r\nBcc: <sem-1-w5-spy@example.org>"]);
    await submit(await signedIn(members[0]!), 1);
    const [mail] = relay.received;
    const head = mail!.raw.slice(0, mail!.raw.indexOf("\r\n\r\n")).split("\r\n");
    expect(head[2]).toBe("From: sem-1-w5 Other  Bcc: <sem-1-w5-spy@example.org>");
    expect(head.length).toBe(4);
    expect(mail!.to).toEqual([members[0]!.email]);
  });

  it("[A29] sends with an empty envelope sender when the sender setting holds no address", async () => {
    await seminar();
    await t.db.sql.query("UPDATE settings SET value = '' WHERE name = 'mail_from'");
    await submit(await signedIn(members[0]!), 1);
    expect(relay.received.map((r) => [r.from, r.raw.split("\r\n")[2]])).toEqual([["", "From: "]]);
  });

  it("[A11] gives each booking its own link, a booking made again after cancelling included", async () => {
    await seminar();
    const agent = await signedIn(members[0]!);
    await submit(agent, 1);
    await t.db.sql.query("UPDATE signups SET cancelled_at = now()");
    await submit(agent, 1);
    const tokens = relay.received.map((r) => tokenOf(r.raw));
    expect(tokens.length).toBe(2);
    expect(new Set(tokens).size).toBe(2);
  });
});

describe("[A23] [A19] [S-03.02.04] when the mail cannot be sent", () => {
  it("[A23] [QR-06] keeps the booking and says the confirmation could not be sent when the relay refuses the mail; one log line, nothing retried", async () => {
    await seminar();
    const agent = await signedIn(members[0]!);
    relay.refuseRecipients(true);
    const before = relay.connections;
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      const res = await submit(agent, 1, "sem-1-w5-private-note");
      expect(res.status).toBe(200);
      expect(mainText(res.text)).toContain(notSent(members[0]!.email));
      expect(mainText(res.text)).not.toContain(booked(members[0]!.email));
      const lines = errors.mock.calls.map((c) => c.join(" "));
      expect(lines.length).toBe(1);
      expect(lines[0]).toMatch(/^confirmation mail not sent: /);
      expect(lines[0]).not.toContain("sem-1-w5-private-note");
      expect(lines[0]).not.toContain("token");
    } finally {
      errors.mockRestore();
    }
    expect((await rows()).length).toBe(1);
    expect(relay.received).toEqual([]);
    expect(relay.connections - before).toBe(1);
  });

  it("[A19] [QR-08] writes no token, note or query string to the log while booking", async () => {
    await seminar();
    const agent = await signedIn(members[0]!);
    const lines: string[] = [];
    const capture = (...a: unknown[]) => void lines.push(a.join(" "));
    const out = vi.spyOn(console, "log").mockImplementation(capture);
    const err = vi.spyOn(console, "error").mockImplementation(capture);
    try {
      await agent.get("/seminars/1?sem-1-w5-query=1");
      await submit(agent, 1, "sem-1-w5-private-note");
    } finally {
      out.mockRestore();
      err.mockRestore();
    }
    const token = tokenOf(relay.received[0]!.raw);
    expect(lines.length).toBeGreaterThan(0);
    for (const secret of [token, "sem-1-w5-private-note", "sem-1-w5-query"]) expect(lines.join("\n")).not.toContain(secret);
  });
});

describe("[A8] cross-site booking (regression)", () => {
  it("[A8] refuses a booking sent from another site with 403, as a page and as a data request; nothing booked, no mail", async () => {
    await seminar();
    const agent = await signedIn(members[0]!);
    for (const [url, headers] of [
      ["/bookings", { Origin: "http://localhost:8481" }],
      ["/bookings", { "Sec-Fetch-Site": "cross-site" }],
      ["/bookings.data", { Origin: "null" }],
    ] as const) {
      let req = agent.post(url).type("form");
      for (const [k, v] of Object.entries(headers)) req = req.set(k, v);
      const res = await req.send({ seminar: "1", dietary: "" });
      expect(res.status, url).toBe(403);
    }
    expect(await rows()).toEqual([]);
    expect(relay.received).toEqual([]);
  });
});
