// A23, QR-06: a confirmation mail that cannot be sent does not undo the booking. The relay's port is closed, a
// listener there never answers (the greeting timeout of DR-07 ends the wait), or the relay refuses the recipient.
// Each time the booking stands, the page says the place is booked and that the confirmation could not be sent (the
// owner's decision, D-21), one log line records the failure, and nothing is retried. When the relay takes the mail, the
// page keeps legacy's wording.
import net, { type AddressInfo } from "node:net";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { startApp, type TestApp } from "../support/app";
import { addAccount, attempt } from "../support/signIn";
import { startRelay } from "../support/smtp";

let t: TestApp;
let port: number;
const NOT_SENT = "Thank you, your place is booked. The confirmation could not be sent to sem-1-w5-fail@example.org.";
const SENT = "Thank you, your place is booked. A confirmation has been sent to sem-1-w5-fail@example.org.";

/** A port nothing listens on (taken from the system, then released). */
async function freePort(): Promise<number> {
  const s = net.createServer();
  await new Promise<void>((r) => s.listen(0, "127.0.0.1", r));
  const p = (s.address() as AddressInfo).port;
  await new Promise<void>((r) => s.close(() => r()));
  return p;
}

beforeAll(async () => {
  port = await freePort();
  t = await startApp({ SMTP_HOST: "127.0.0.1", SMTP_PORT: String(port), SMTP_REQUIRE_TLS: "false" });
  await t.db.sql.query("INSERT INTO settings (name, value) VALUES ('site_name', 'sem-1-w5 Seminars'), ('mail_from', 'sem-1-w5 <sem-1-w5@example.org>')");
  await addAccount(t.db, "sem-1-w5-fail@example.org", "sem-1-w5-pass", "sem-1-w5 Fail");
  for (let i = 0; i < 4; i++) {
    await t.db.sql.query("INSERT INTO seminars (title, seminar_date, start_time, room) VALUES ('sem-1-w5 Seminar', '2099-01-01', '10:00', 'sem-1-w5 Room')");
  }
}, 60_000);
afterAll(async () => { await t?.close(); });

async function bookWhileLogging(number: number) {
  const agent = request.agent(t.app);
  await attempt(agent, { email: "sem-1-w5-fail@example.org", password: "sem-1-w5-pass" });
  const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
  try {
    const started = performance.now();
    const res = await agent.post("/bookings").type("form").send({ seminar: String(number), dietary: "sem-1-w5-private-note" });
    return { res, ms: performance.now() - started, text: res.text.replace(/<!-- -->/g, ""), lines: errors.mock.calls.map((c) => c.join(" ")) };
  } finally {
    errors.mockRestore();
  }
}
const stored = async (seminarId: number) => (await t.db.sql.query("SELECT count(*)::int AS n FROM signups WHERE seminar_id = $1 AND cancelled_at IS NULL", [seminarId])).rows[0].n;

describe("[A23] [QR-06] [S-03.02.04] a mail that cannot be sent", () => {
  it("[A23] [QR-06] [A19] with the relay's port closed, the booking stands, the page says the confirmation could not be sent, one log line, no note in it", async () => {
    const { res, text, lines } = await bookWhileLogging(1);
    expect(res.status).toBe(200);
    expect(text).toContain(`<p>${NOT_SENT}</p>`);
    expect(text).not.toContain("A confirmation has been sent");
    expect(text).toContain('<a href="/">Back to the list</a>');
    expect(await stored(1)).toBe(1);
    expect(lines.length).toBe(1);
    expect(lines[0]).toMatch(/^confirmation mail not sent: ESOCKET .*ECONNREFUSED/);
    expect(lines[0]).not.toContain("sem-1-w5-private-note");
  });

  it("[A23] [QR-06] with a relay that accepts the connection and never answers, the wait ends after the greeting timeout and counts as not sent; one attempt, no retry", async () => {
    let connections = 0;
    const silent = net.createServer((socket) => { connections++; socket.on("error", () => undefined); });
    await new Promise<void>((r) => silent.listen(port, "127.0.0.1", r));
    try {
      const { res, ms, text, lines } = await bookWhileLogging(2);
      expect(res.status).toBe(200);
      expect(text).toContain(`<p>${NOT_SENT}</p>`);
      expect(text).not.toContain("A confirmation has been sent");
      expect(await stored(2)).toBe(1);
      expect(ms).toBeGreaterThan(4500);
      expect(ms).toBeLessThan(9000);
      expect(lines.length).toBe(1);
      expect(lines[0]).toMatch(/^confirmation mail not sent: ETIMEDOUT /);
      await new Promise((r) => setTimeout(r, 500));
      expect(connections).toBe(1);
    } finally {
      await new Promise<void>((r) => silent.close(() => r()));
    }
  }, 20_000);

  it("[A23] [QR-06] with a relay that refuses the recipient, the booking stands and the page says the confirmation could not be sent; one attempt, no retry", async () => {
    const relay = await startRelay({ port });
    relay.refuseRecipients(true);
    try {
      const { res, text, lines } = await bookWhileLogging(3);
      expect(res.status).toBe(200);
      expect(text).toContain(`<p>${NOT_SENT}</p>`);
      expect(text).not.toContain("A confirmation has been sent");
      expect(await stored(3)).toBe(1);
      expect(relay.received.length).toBe(0);
      expect(relay.connections).toBe(1);
      expect(lines.length).toBe(1);
      expect(lines[0]).toMatch(/^confirmation mail not sent: EENVELOPE /);
      expect(lines[0]).not.toContain("sem-1-w5-private-note");
    } finally {
      await relay.close();
    }
  });

  it("[A23] [QR-06] [S-03.01.11] with a relay that takes the mail, the page keeps legacy's wording and nothing is logged", async () => {
    const relay = await startRelay({ port });
    try {
      const { res, text, lines } = await bookWhileLogging(4);
      expect(res.status).toBe(200);
      expect(text).toContain(`<p>${SENT}</p>`);
      expect(text).not.toContain("could not be sent");
      expect(await stored(4)).toBe(1);
      expect(relay.received.length).toBe(1);
      expect(lines.length).toBe(0);
    } finally {
      await relay.close();
    }
  });
});
