// A4 (QR-14; DR-10, DR-16): failed sign-ins are limited per client address and account address together, here at a
// limit of 3.
import http from "node:http";
import type { AddressInfo } from "node:net";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { startApp, type TestApp } from "../support/app";
import { addAccount, attempt, FAILED } from "../support/signIn";

let t: TestApp;
let id: number;
let other: number;
beforeAll(async () => {
  t = await startApp({ SIGNIN_ADDRESS_LIMIT: "3", SIGNIN_ADDRESS_WINDOW_MINUTES: "15", SIGNIN_ADDRESS_BLOCK_MINUTES: "15", MAX_LOGIN_ATTEMPTS: "1000" });
  id = await addAccount(t.db, "sem-1-w3-limit@example.org", "limit-pass", "sem-1-w3 Limit");
  other = await addAccount(t.db, "sem-1-ansd-colleague@example.org", "colleague-pass", "sem-1-ansD Colleague");
}, 60_000);
afterAll(async () => { await t?.close(); });
beforeEach(async () => {
  await t.db.sql.query("TRUNCATE sign_in_limits");
  await t.db.sql.query("UPDATE accounts SET failed_logins = 0, last_failed = NULL, last_login = NULL WHERE id IN ($1, $2)", [id, other]);
});

const wrong = () => attempt(request(t.app), { email: "sem-1-w3-limit@example.org", password: "wrong" });
const right = () => attempt(request(t.app), { email: "sem-1-w3-limit@example.org", password: "limit-pass" });
const account = async () => (await t.db.sql.query("SELECT failed_logins, last_login FROM accounts WHERE id = $1", [id])).rows[0];

describe("[A4] [QR-14] the limit per client address and account address", () => {
  it("[A4] [QR-14] allows the limit's number of failures, then refuses every attempt, the right password too, as a failure, without touching the account", async () => {
    for (let i = 0; i < 3; i++) expect((await wrong()).text).toContain(FAILED);
    expect((await account()).failed_logins).toBe(3);
    const refused = await right();
    expect(refused.status).toBe(200);
    expect(refused.text).toContain(FAILED);
    expect(refused.headers.location).toBeUndefined();
    expect(await wrong()).toMatchObject({ status: 200 });
    expect(await account()).toEqual({ failed_logins: 3, last_login: null });
  });

  it("[A4] [QR-14] one account's used-up allowance does not refuse another account's sign-in from the same client address", async () => {
    for (let i = 0; i < 3; i++) await wrong();
    expect((await right()).status).toBe(200); // this pair is blocked
    const colleague = await attempt(request(t.app), { email: "sem-1-ansd-colleague@example.org", password: "colleague-pass" });
    expect(colleague.status).toBe(302);
    expect((await t.db.sql.query("SELECT last_login FROM accounts WHERE id = $1", [other])).rows[0].last_login).not.toBeNull();
  });

  it("[A4] [QR-14] counts the account address as sign-in matches it: another letter case or spaces around it use the same allowance", async () => {
    await wrong();
    await attempt(request(t.app), { email: " SEM-1-W3-Limit@Example.org ", password: "wrong" });
    await attempt(request(t.app), { email: "sem-1-w3-limit@EXAMPLE.ORG\t", password: "wrong" });
    expect((await right()).status).toBe(200);
  });

  it("[A4] [QR-14] limits an address that belongs to no account like any other: refused once its allowance is used", async () => {
    const nobody = () => attempt(request(t.app), { email: "sem-1-ansd-nobody@example.org", password: "x" });
    for (let i = 0; i < 3; i++) await nobody();
    const lines: string[] = [];
    const spy = vi.spyOn(console, "log").mockImplementation((...a: unknown[]) => void lines.push(a.join(" ")));
    try {
      await nobody();
    } finally {
      spy.mockRestore();
    }
    expect(lines.filter((l) => l.startsWith("sign-in refused: address blocked"))).toHaveLength(1);
  });

  it("[A4] gives the unit back on a success, so only failures count", async () => {
    await wrong();
    await wrong();
    expect((await right()).status).toBe(302);
    expect((await right()).status).toBe(302);
    expect((await wrong()).text).toContain(FAILED); // the third failure: still checked against the account
    expect((await account()).failed_logins).toBe(1); // (the successes cleared the account's own count)
    expect((await right()).status).toBe(200); // the allowance is used: refused, the right password too
  });

  it("[A4] logs one line naming the blocked client address, without the email", async () => {
    for (let i = 0; i < 3; i++) await wrong();
    const lines: string[] = [];
    const spy = vi.spyOn(console, "log").mockImplementation((...a: unknown[]) => void lines.push(a.join(" ")));
    try {
      await right();
    } finally {
      spy.mockRestore();
    }
    const blocked = lines.filter((l) => l.startsWith("sign-in refused: address blocked"));
    expect(blocked).toHaveLength(1);
    expect(blocked[0]).toMatch(/\(127\.0\.0\.1\)$/);
    expect(lines.join("\n")).not.toContain("sem-1-w3-limit");
  });

  it("[A4] logs the block once, not on each refusal while it lasts", async () => {
    const lines: string[] = [];
    const spy = vi.spyOn(console, "log").mockImplementation((...a: unknown[]) => void lines.push(a.join(" ")));
    try {
      for (let i = 0; i < 3; i++) await wrong();
      for (let i = 0; i < 4; i++) expect((await (i % 2 ? wrong() : right())).text).toContain(FAILED);
    } finally {
      spy.mockRestore();
    }
    expect(lines.filter((l) => l.startsWith("sign-in refused: address blocked"))).toHaveLength(1);
  });

  it("[A4] counts simultaneous failures without exceeding the limit", async () => {
    const results = await Promise.all(Array.from({ length: 10 }, () => wrong()));
    expect(results.every((r) => r.status === 200 && r.text.includes(FAILED))).toBe(true);
    expect((await account()).failed_logins).toBe(3);
  });

  it("[A4] counts two client addresses apart (127.0.0.1 and ::1)", async () => {
    const server = http.createServer(t.app);
    await new Promise<void>((resolve) => server.listen(0, "::", resolve));
    const port = (server.address() as AddressInfo).port;
    const post = (host: string, password: string) =>
      new Promise<number>((resolve, reject) => {
        const body = `email=sem-1-w3-limit%40example.org&password=${encodeURIComponent(password)}`;
        const req = http.request({ host, port, path: "/sign-in", method: "POST", agent: false,
          headers: { "content-type": "application/x-www-form-urlencoded", "content-length": Buffer.byteLength(body) } }, (res) => {
          res.resume();
          res.on("end", () => resolve(res.statusCode!));
        });
        req.on("error", reject);
        req.end(body);
      });
    try {
      for (let i = 0; i < 3; i++) await post("127.0.0.1", "wrong");
      expect(await post("127.0.0.1", "limit-pass")).toBe(200);
      expect(await post("::1", "limit-pass")).toBe(302);
      expect(await post("::1", "wrong")).toBe(200);
      const keys = (await t.db.sql.query("SELECT key FROM sign_in_limits ORDER BY key")).rows.map((r) => r.key as string);
      expect(keys.some((k) => k.startsWith("rlflx:127.0.0.1 "))).toBe(true);
      expect(keys.some((k) => k.startsWith("rlflx:0000:0000:0000:0000::/64 "))).toBe(true);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it("[A4] answers the error page when the limiter's store fails, and signs nobody in", async () => {
    await t.db.sql.query("ALTER TABLE sign_in_limits RENAME TO sign_in_limits_away");
    try {
      const res = await right();
      expect(res.status).toBe(500);
      expect(res.text).toContain("Sorry, the request could not be completed.");
      expect((await account()).last_login).toBeNull();
    } finally {
      await t.db.sql.query("ALTER TABLE sign_in_limits_away RENAME TO sign_in_limits");
    }
  });
});

describe("[A19] what the limit keeps", () => {
  const rows = async () => (await t.db.sql.query("SELECT key, points FROM sign_in_limits ORDER BY key")).rows as Array<{ key: string; points: number }>;

  it("[A19] keeps nothing for an address whose sign-ins succeed", async () => {
    expect((await right()).status).toBe(302);
    expect(await rows()).toEqual([]);
    await wrong();
    expect((await right()).status).toBe(302);
    expect((await rows()).map((r) => r.points)).toEqual([1]); // a failure in the window is kept, and only that
  });

  it("[A19] removes a count once its window or block has ended, and keeps the counts still running", async () => {
    await wrong();
    await t.db.sql.query("INSERT INTO sign_in_limits (key, points, expire) VALUES ('sem-1-g1-ended', 2, $1)", [Date.now() - 1000]);
    const { pruneSignInLimits } = await t.load<typeof import("../../server/auth/addressLimit.server")>("./server/auth/addressLimit.server.ts");
    await pruneSignInLimits();
    expect((await rows()).map((r) => r.key)).toEqual([expect.stringMatching(/^rlflx:127\.0\.0\.1 [0-9a-f]{64}$/)]);
  });
});
