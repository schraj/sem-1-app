// How long a sign-in lasts and what its cookie is (A6, QR-11): the idle period DR-05 sets, restarted by each page,
// and a cookie that ends with the browser.
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startApp, type TestApp } from "../support/app";
import { addAccount, attempt, signedInName } from "../support/signIn";

/** DR-05's idle period, in seconds. */
const IDLE_SECONDS = 1440;

let t: TestApp;
beforeAll(async () => {
  t = await startApp({ SIGNIN_ADDRESS_LIMIT: "100000" });
  await t.db.sql.query(`INSERT INTO settings (name, value) VALUES ('site_name', 'sem-1-g4 Site'), ('contact_email', 'sem-1-g4@example.org')`);
  await addAccount(t.db, "sem-1-g4-member@example.org", "member-pass", "sem-1-g4 Member");
}, 60_000);
afterAll(async () => { await t?.close(); });

const sessionCookie = (res: request.Response) =>
  ((res.headers["set-cookie"] as unknown as string[] | undefined) ?? []).find((c) => c.startsWith("sid="));
const sidOf = (cookie: string) => decodeURIComponent(cookie.split(";")[0]!.slice("sid=".length)).replace(/^s:/, "").split(".")[0]!;
/** Seconds from now until the stored session expires. */
async function secondsLeft(sid: string) {
  const { rows } = await t.db.sql.query("SELECT extract(epoch FROM expire - now()) AS left FROM session WHERE sid = $1", [sid]);
  return Number(rows[0].left);
}

/** The cookie's attributes, lower-cased, without its value. */
const attributes = (cookie: string) => cookie.split(";").slice(1).map((a) => a.trim().toLowerCase());

describe("[A6] [QR-11] [S-01.03.04] the session cookie", () => {
  it("[A6] [QR-11] [S-01.03.04] every first visit sets it: HttpOnly, SameSite=Lax, path /, no expiry, not Secure on an http site", async () => {
    const cookie = sessionCookie(await request(t.app).get("/"));
    expect(cookie).toBeDefined();
    const attrs = attributes(cookie!);
    expect(attrs).toEqual(expect.arrayContaining(["httponly", "samesite=lax", "path=/"]));
    expect(attrs.filter((a) => a.startsWith("expires") || a.startsWith("max-age"))).toEqual([]);
    expect(attrs).not.toContain("secure");
  });

  it("[A6] is Secure when the site address is https, behind a trusted proxy that ends TLS", async () => {
    const https = await startApp({ SITE_URL: "https://localhost:3000/", TRUST_PROXY: "loopback" });
    try {
      const cookie = sessionCookie(await request(https.app).get("/").set("X-Forwarded-Proto", "https"));
      expect(cookie).toBeDefined();
      const attrs = attributes(cookie!);
      expect(attrs).toEqual(expect.arrayContaining(["secure", "httponly", "samesite=lax", "path=/"]));
      expect(attrs.filter((a) => a.startsWith("expires") || a.startsWith("max-age"))).toEqual([]);
    } finally {
      await https.close();
    }
  }, 60_000);
});

describe("[A6] [QR-11] a sign-in ends after the idle period", () => {
  it("[A6] [QR-11] the session expires DR-05's idle period after the last page, each page restarts it, and past it the member is signed out", async () => {
    const agent = request.agent(t.app);
    const res = await attempt(agent, { email: "sem-1-g4-member@example.org", password: "member-pass", next: "/" });
    expect(res.status).toBe(302);
    const sid = sidOf(sessionCookie(res)!);
    expect(await secondsLeft(sid)).toBeGreaterThan(IDLE_SECONDS - 10);
    expect(await secondsLeft(sid)).toBeLessThanOrEqual(IDLE_SECONDS + 1);

    // A page shortly before the end restarts the period.
    await t.db.sql.query("UPDATE session SET expire = now() + interval '60 seconds' WHERE sid = $1", [sid]);
    const page = await agent.get("/");
    expect(signedInName(page.text)).toBe("sem-1-g4 Member");
    expect(await secondsLeft(sid)).toBeGreaterThan(IDLE_SECONDS - 10);

    // The clock moved past the period: the next page is signed out.
    await t.db.sql.query("UPDATE session SET expire = now() - interval '1 second' WHERE sid = $1", [sid]);
    expect(signedInName((await agent.get("/")).text)).toBe("");
  });
});
