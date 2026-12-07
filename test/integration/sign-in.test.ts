// Signing in through the application (F-01.01): the match (A2), the one failure page (A2), the account lock (A3), the
// session (A5), the destination (A7), links and logs (A17, A19).
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { startApp, type TestApp } from "../support/app";
import { addAccount, attempt, comparable, FAILED, signedInName } from "../support/signIn";

let t: TestApp;
let time: typeof import("../../server/time/time.server");
const ids = {} as Record<"member" | "capitals" | "prefUpper" | "prefExact" | "twoFirst" | "twoSecond" | "plain" | "lock" | "burst", number>;
beforeAll(async () => {
  t = await startApp({ SIGNIN_ADDRESS_LIMIT: "100000" });
  time = await t.load("./server/time/time.server.ts");
  await t.db.sql.query(`INSERT INTO settings (name, value) VALUES ('site_name', 'sem-1-w3 Site'), ('contact_email', 'sem-1-w3@example.org')`);
  ids.member = await addAccount(t.db, "sem-1-w3-member@example.org", "Right Pass", "sem-1-w3 Member");
  ids.capitals = await addAccount(t.db, "Sem-1-W3-Capitals@Example.org", "caps-pass", "sem-1-w3 Capitals");
  ids.prefUpper = await addAccount(t.db, "SEM-1-W3-PREF@example.org", "upper-pass", "sem-1-w3 Pref Upper");
  ids.prefExact = await addAccount(t.db, "sem-1-w3-pref@example.org", "exact-pass", "sem-1-w3 Pref Exact");
  ids.twoFirst = await addAccount(t.db, "SEM-1-W3-TWO@example.org", "first-pass", "sem-1-w3 Two First");
  ids.twoSecond = await addAccount(t.db, "Sem-1-W3-Two@example.org", "second-pass", "sem-1-w3 Two Second");
  ids.plain = await addAccount(t.db, "sem-1-w3-plain@example.org", "", "sem-1-w3 Plain", { password_hash: "plain-text" });
  ids.lock = await addAccount(t.db, "sem-1-w3-lock@example.org", "lock-pass", "sem-1-w3 Lock");
  ids.burst = await addAccount(t.db, "sem-1-w3-burst@example.org", "burst-pass", "sem-1-w3 Burst");
}, 60_000);
afterAll(async () => { time?.setClock(undefined); await t?.close(); });
beforeEach(() => time.setClock(undefined));

const account = async (id: number) => (await t.db.sql.query("SELECT failed_logins, last_failed, last_login FROM accounts WHERE id = $1", [id])).rows[0];

describe("[A2] [S-01.01.01] who signs in", () => {
  it("[A2] [S-01.01.01] a matching address and password sign in, redirect to the list, and record the time; the count is cleared", async () => {
    await t.db.sql.query("UPDATE accounts SET failed_logins = 3 WHERE id = $1", [ids.member]);
    time.setClock(() => new Date("2026-12-07T10:00:00Z"));
    const agent = request.agent(t.app);
    const res = await attempt(agent, { email: "sem-1-w3-member@example.org", password: "Right Pass", next: "/" });
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe("/");
    expect(res.text).toBe("");
    expect(signedInName((await agent.get("/")).text)).toBe("sem-1-w3 Member");
    expect(await account(ids.member)).toMatchObject({ failed_logins: 0, last_login: new Date("2026-12-07T10:00:00Z") });
  });

  it("[A2] [S-01.01.01] ignores spaces around the address and its ASCII letter case", async () => {
    const res = await attempt(request(t.app), { email: " \t SEM-1-W3-Member@Example.ORG \n", password: "Right Pass" });
    expect(res.status).toBe(302);
  });

  it("[A2] [S-01.01.01] the password must match as typed", async () => {
    for (const p of ["right pass", "Right Pass ", " Right Pass", "RIGHT PASS"]) {
      const res = await attempt(request(t.app), { email: "sem-1-w3-member@example.org", password: p });
      expect(res.status, p).toBe(200);
      expect(res.text).toContain(FAILED);
    }
    await attempt(request(t.app), { email: "sem-1-w3-member@example.org", password: "Right Pass" });
  });

  it("[A2] an account stored with capital letters signs in (B-05 fixed)", async () => {
    const res = await attempt(request(t.app), { email: "sem-1-w3-capitals@example.org", password: "caps-pass" });
    expect(res.status).toBe(302);
  });

  it("[A2] prefers an exact match over one without regard to case, even with a lower id", async () => {
    const agent = request.agent(t.app);
    expect((await attempt(agent, { email: "sem-1-w3-pref@example.org", password: "exact-pass" })).status).toBe(302);
    expect(signedInName((await agent.get("/")).text)).toBe("sem-1-w3 Pref Exact");
    expect((await attempt(request(t.app), { email: "sem-1-w3-pref@example.org", password: "upper-pass" })).status).toBe(200);
  });

  it("[A2] among matches without regard to case, uses the lowest id", async () => {
    expect((await attempt(request(t.app), { email: "sem-1-w3-two@example.org", password: "first-pass" })).status).toBe(302);
    expect((await attempt(request(t.app), { email: "sem-1-w3-two@example.org", password: "second-pass" })).status).toBe(200);
  });
});

describe("[A36] [A37] form values are read one way", () => {
  it("[A36] [A37] an address sent as a file in a multipart form reads as empty: the form again with an empty address field", async () => {
    const res = await request(t.app)
      .post("/sign-in")
      .attach("email", Buffer.from("sem-1-g5"), "sem-1-g5.txt")
      .field("password", "x")
      .field("next", "/");
    expect(res.status).toBe(200);
    expect(res.text).toContain(FAILED);
    expect(res.text).not.toContain("[object File]");
    expect(res.text).toContain(`name="email" value=""`);
  });
});

describe("[A2] [S-01.01.02] one page for every failure", () => {
  it("[A2] [S-01.01.02] answers every failure with status 200 and the same page, the address trimmed and lower-cased and no password", async () => {
    await t.db.sql.query("UPDATE accounts SET failed_logins = 5, last_failed = now() WHERE id = $1", [ids.lock]);
    // Each case's own address, as the page offers it again, is blanked; the rest of the page must be identical.
    const cases: Array<[string, Record<string, string>, string]> = [
      ["unknown", { email: "  SEM-1-W3-Nobody@Example.org ", password: "x" }, "sem-1-w3-nobody@example.org"],
      ["wrong password", { email: "sem-1-w3-member@example.org", password: "x" }, "sem-1-w3-member@example.org"],
      ["unreadable hash", { email: "sem-1-w3-plain@example.org", password: "plain-text" }, "sem-1-w3-plain@example.org"],
      ["locked, right password", { email: "sem-1-w3-lock@example.org", password: "lock-pass" }, "sem-1-w3-lock@example.org"],
      ["empty", { email: "", password: "" }, ""],
    ];
    const pages: string[] = [];
    const mains: string[] = [];
    for (const [name, fields, shown] of cases) {
      const res = await attempt(request(t.app), { ...fields, next: "/seminars/3" });
      expect(res.status, name).toBe(200);
      expect(res.text, name).toContain(`<p>${FAILED}</p>`);
      expect(res.text, name).toContain(`name="email" value="${shown}"`);
      expect(res.text, name).toContain('<input type="hidden" name="next" value="/seminars/3"/>');
      expect(res.text, name).toMatch(/<input type="password" size="40" name="password"\/>/);
      expect(res.text, name).toContain("<title>Sign in - sem-1-w3 Site</title>");
      expect(signedInName(res.text), name).toBe("");
      const page = shown ? comparable(res.text).split(shown).join("EMAIL") : comparable(res.text);
      mains.push(page.slice(page.indexOf("<main>"), page.indexOf("</main>")).replace(/name="email" value="[^"]*"/, ""));
      if (shown) pages.push(page);
    }
    expect(new Set(pages).size).toBe(1);
    expect(new Set(mains).size).toBe(1);
    await t.db.sql.query("UPDATE accounts SET failed_logins = 0, last_failed = NULL WHERE id = $1", [ids.lock]);
  });

  it("[A2] [S-01.01.08] a failure leaves the session as it was", async () => {
    const agent = request.agent(t.app);
    await attempt(agent, { email: "sem-1-w3-member@example.org", password: "Right Pass" });
    const res = await attempt(agent, { email: "sem-1-w3-nobody@example.org", password: "x" });
    expect(res.status).toBe(200);
    expect(signedInName(res.text)).toBe("sem-1-w3 Member");
    expect(signedInName((await agent.get("/")).text)).toBe("sem-1-w3 Member");
  });
});

describe("[A3] [S-01.01.04] [S-01.01.05] the account lock", () => {
  const wrongAt = async (iso: string) => {
    time.setClock(() => new Date(iso));
    return attempt(request(t.app), { email: "sem-1-w3-lock@example.org", password: "wrong" });
  };
  const rightAtPage = async (iso: string) => {
    time.setClock(() => new Date(iso));
    return attempt(request(t.app), { email: "sem-1-w3-lock@example.org", password: "lock-pass" });
  };
  const rightAt = async (iso: string) => {
    time.setClock(() => new Date(iso));
    return (await attempt(request(t.app), { email: "sem-1-w3-lock@example.org", password: "lock-pass" })).status === 302;
  };

  it("[A3] [S-01.01.04] four wrong passwords and the right one sign in; the fifth locks for 15 minutes from that attempt", async () => {
    await t.db.sql.query("UPDATE accounts SET failed_logins = 0, last_failed = NULL WHERE id = $1", [ids.lock]);
    for (let i = 0; i < 4; i++) await wrongAt("2026-12-07T09:00:00Z");
    expect(await rightAt("2026-12-07T09:00:01Z")).toBe(true);
    for (let i = 0; i < 5; i++) await wrongAt(`2026-12-07T09:0${i}:00Z`); // the fifth at 09:04
    expect(await account(ids.lock)).toMatchObject({ failed_logins: 5, last_failed: new Date("2026-12-07T09:04:00Z") });
    expect(await rightAt("2026-12-07T09:18:59Z")).toBe(false);
    expect(await rightAt("2026-12-07T09:19:00Z")).toBe(true);
    expect((await account(ids.lock)).failed_logins).toBe(0);
  });

  it("[A3] [S-01.01.04] attempts while locked are not counted and do not move the time", async () => {
    await t.db.sql.query("UPDATE accounts SET failed_logins = 0, last_failed = NULL WHERE id = $1", [ids.lock]);
    for (let i = 0; i < 5; i++) await wrongAt("2026-12-07T10:00:00Z");
    await wrongAt("2026-12-07T10:10:00Z");
    expect(await rightAt("2026-12-07T10:11:00Z")).toBe(false);
    expect(await account(ids.lock)).toMatchObject({ failed_logins: 5, last_failed: new Date("2026-12-07T10:00:00Z") });
    expect(await rightAt("2026-12-07T10:15:00Z")).toBe(true);
  });

  it("[A3] [S-01.01.05] the count starts again from zero when the lock ends: four wrong and the right one sign in (D-22)", async () => {
    await t.db.sql.query("UPDATE accounts SET failed_logins = 0, last_failed = NULL WHERE id = $1", [ids.lock]);
    for (let i = 0; i < 5; i++) await wrongAt("2026-12-07T11:00:00Z");
    for (let i = 0; i < 4; i++) await wrongAt("2026-12-07T11:15:00Z"); // the lock has ended at 11:15:00: each counts from zero
    expect(await account(ids.lock)).toMatchObject({ failed_logins: 4, last_failed: new Date("2026-12-07T11:15:00Z") });
    expect(await rightAt("2026-12-07T11:15:01Z")).toBe(true);
    expect((await account(ids.lock)).failed_logins).toBe(0);
  });

  it("[A3] [S-01.01.05] after a lock has ended, the fifth wrong password locks again, and the right one then gets the one message (D-22)", async () => {
    await t.db.sql.query("UPDATE accounts SET failed_logins = 0, last_failed = NULL WHERE id = $1", [ids.lock]);
    for (let i = 0; i < 5; i++) await wrongAt("2026-12-07T11:00:00Z");
    await wrongAt("2026-12-07T11:20:00Z"); // one wrong password after the lock: counted as the first, no lock
    expect(await account(ids.lock)).toMatchObject({ failed_logins: 1, last_failed: new Date("2026-12-07T11:20:00Z") });
    expect(await rightAt("2026-12-07T11:20:01Z")).toBe(true);
    for (let i = 0; i < 5; i++) await wrongAt("2026-12-07T11:30:00Z");
    expect(await account(ids.lock)).toMatchObject({ failed_logins: 5, last_failed: new Date("2026-12-07T11:30:00Z") });
    const locked = await rightAtPage("2026-12-07T11:44:59Z");
    expect(locked.status).toBe(200);
    expect(locked.text).toContain(FAILED);
    expect(await rightAt("2026-12-07T11:45:00Z")).toBe(true);
  });

  it("[A3] a count at the maximum with no time of a wrong password recorded is a lock that has ended (D-22)", async () => {
    await t.db.sql.query("UPDATE accounts SET failed_logins = 9, last_failed = NULL WHERE id = $1", [ids.lock]);
    await wrongAt("2026-12-07T12:00:00Z");
    expect((await account(ids.lock)).failed_logins).toBe(1);
  });

  it("[A3] a burst of simultaneous wrong passwords on one account counts no more than the maximum and stays locked", async () => {
    await t.db.sql.query("UPDATE accounts SET failed_logins = 0, last_failed = NULL WHERE id = $1", [ids.burst]);
    const results = await Promise.all(
      Array.from({ length: 12 }, () => attempt(request(t.app), { email: "sem-1-w3-burst@example.org", password: "wrong" })),
    );
    expect(results.map((r) => r.status)).toEqual(Array(12).fill(200));
    expect((await account(ids.burst)).failed_logins).toBe(5);
    expect((await attempt(request(t.app), { email: "sem-1-w3-burst@example.org", password: "burst-pass" })).status).toBe(200);
  });

  it("[A3] a burst of simultaneous wrong passwords one short of the lock counts exactly one, and the right password is then refused", async () => {
    await t.db.sql.query("UPDATE accounts SET failed_logins = 4, last_failed = now() WHERE id = $1", [ids.burst]);
    const results = await Promise.all(
      Array.from({ length: 8 }, () => attempt(request(t.app), { email: "sem-1-w3-burst@example.org", password: "wrong" })),
    );
    expect(results.map((r) => r.status)).toEqual(Array(8).fill(200));
    expect((await account(ids.burst)).failed_logins).toBe(5);
    expect((await attempt(request(t.app), { email: "sem-1-w3-burst@example.org", password: "burst-pass" })).status).toBe(200);
  });

  it("[A3] a burst of the right password and seven wrong ones on an account one short of the lock signs in at most once and ends locked", async () => {
    await t.db.sql.query("UPDATE accounts SET failed_logins = 4, last_failed = now() WHERE id = $1", [ids.burst]);
    const results = await Promise.all(
      Array.from({ length: 8 }, (_, i) => attempt(request(t.app), { email: "sem-1-w3-burst@example.org", password: i === 3 ? "burst-pass" : "wrong" })),
    );
    // Decided one at a time from a count of four: the right password signs in only if it is decided before every wrong
    // one (then the seven wrong ones count from zero and lock at five); after any wrong one it is refused.
    expect(results.filter((r) => r.status === 302).length).toBeLessThanOrEqual(1);
    expect((await account(ids.burst)).failed_logins).toBe(5);
  });
});

describe("[A5] [S-01.01.08] the session", () => {
  it("[A5] issues a new session identifier at sign-in; the one held before is not signed in", async () => {
    const before = (await request(t.app).get("/")).headers["set-cookie"]![0]!.split(";")[0]!;
    const res = await attempt(request(t.app), { email: "sem-1-w3-member@example.org", password: "Right Pass" }, { headers: { Cookie: before } });
    const after = res.headers["set-cookie"]![0]!.split(";")[0]!;
    expect(after).toMatch(/^sid=/);
    expect(after).not.toBe(before);
    expect(signedInName((await request(t.app).get("/").set("Cookie", after)).text)).toBe("sem-1-w3 Member");
    expect(signedInName((await request(t.app).get("/").set("Cookie", before)).text)).toBe("");
  });

  it("[A5] [S-01.01.08] signing in as another account replaces the current one", async () => {
    const agent = request.agent(t.app);
    await attempt(agent, { email: "sem-1-w3-member@example.org", password: "Right Pass" });
    await attempt(agent, { email: "sem-1-w3-capitals@example.org", password: "caps-pass" });
    expect(signedInName((await agent.get("/")).text)).toBe("sem-1-w3 Capitals");
  });
});

describe("[A7] [A17] [S-01.01.11] the destination", () => {
  const signInTo = (fields: Record<string, string>, opts: { url?: string; headers?: Record<string, string> } = {}) =>
    attempt(request(t.app), { email: "sem-1-w3-member@example.org", password: "Right Pass", ...fields }, opts);

  it("[A7] follows a path inside the application exactly as given", async () => {
    for (const next of ["/seminars/3", "/x?y=1", "seminars/3"]) expect((await signInTo({ next })).headers.location, next).toBe(next);
  });

  it("[A7] [S-01.01.11] sends another site's address, a scheme-less one, javascript:, a line break or a leading space to the list (B-01, B-02 fixed)", async () => {
    for (const next of ["http://localhost:8481/livez", "//localhost:8481/livez", "/\\evil.example", "javascript:alert(1)", "/\nX: y", " //localhost:8481/livez"]) {
      const res = await signInTo({ next });
      expect(res.status, JSON.stringify(next)).toBe(302);
      expect(res.headers.location, JSON.stringify(next)).toBe("/");
    }
  });

  it("[A7] [S-01.01.11] redirects an empty destination to the empty address, with an empty body", async () => {
    const res = await signInTo({ next: "" }, { url: "/sign-in?next=" });
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe("");
    expect(res.text).toBe("");
  });

  it("[A7] [S-01.01.11] redirects a destination sent as a list to Array, unresolved", async () => {
    const res = await request(t.app).post("/sign-in").type("form").send("email=sem-1-w3-member%40example.org&password=Right+Pass&next%5B%5D=%2Fx");
    expect(res.headers.location).toBe("Array");
  });

  it("[A7] [S-01.01.11] takes the cookie named next over the form, and the form over the address", async () => {
    expect((await signInTo({ next: "/from-form" }, { url: "/sign-in?next=%2Ffrom-address", headers: { Cookie: "next=%2Ffrom-cookie" } })).headers.location).toBe("/from-cookie");
    expect((await signInTo({ next: "/from-form" }, { url: "/sign-in?next=%2Ffrom-address" })).headers.location).toBe("/from-form");
    expect((await request(t.app).post("/sign-in?next=%2Ffrom-address").type("form").send({ email: "sem-1-w3-member@example.org", password: "Right Pass" })).headers.location).toBe("/from-address");
    expect((await request(t.app).post("/sign-in").type("form").send({ email: "sem-1-w3-member@example.org", password: "Right Pass" })).headers.location).toBe("/");
  });

  it("[A7] [S-01.01.10] the form carries the destination from the cookie or the address, the list by default, nothing for a list", async () => {
    const hidden = async (url: string, cookie?: string) => {
      const r = request(t.app).get(url);
      const res = cookie ? await r.set("Cookie", cookie) : await r;
      return /<input type="hidden" name="next" value="([^"]*)"\/>/.exec(res.text)?.[1];
    };
    expect(await hidden("/sign-in")).toBe("/");
    expect(await hidden("/sign-in?next=%2Fseminars%2F3")).toBe("/seminars/3");
    expect(await hidden("/sign-in?next=%2Fa", "next=%2Fb")).toBe("/b");
    expect(await hidden("/sign-in?next%5B%5D=%2Fa")).toBe("");
  });

  it("[A17] never builds the redirect from a request header", async () => {
    const res = await signInTo({ next: "/seminars/3" }, { headers: { Host: "evil.example", "X-Forwarded-Host": "evil.example" } });
    expect(res.headers.location).toBe("/seminars/3");
  });
});

describe("[A19] what the log keeps", () => {
  it("[A19] no log line holds the password or the address typed, failed or successful", async () => {
    const lines: string[] = [];
    const spies = (["log", "info", "warn", "error"] as const).map((m) => vi.spyOn(console, m).mockImplementation((...a: unknown[]) => void lines.push(a.join(" "))));
    try {
      await attempt(request(t.app), { email: "sem-1-w3-member@example.org", password: "Right Pass", next: "/x?secret=1" }, { url: "/sign-in?next=%2Fx%3Fsecret%3D1" });
      await attempt(request(t.app), { email: "sem-1-w3-nobody@example.org", password: "Secret Typed" });
    } finally {
      for (const s of spies) s.mockRestore();
    }
    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) {
      expect(line).not.toMatch(/Right Pass|Secret Typed|sem-1-w3-member|sem-1-w3-nobody|secret=1/);
    }
  });
});
