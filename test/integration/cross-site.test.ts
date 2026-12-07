// A8 (QR-24): a form submission from another site is refused before any page code runs, and changes nothing.
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startApp, type TestApp } from "../support/app";
import { addAccount, attempt, signedInName } from "../support/signIn";

let t: TestApp;
let id: number;
beforeAll(async () => {
  t = await startApp({ SIGNIN_ADDRESS_LIMIT: "100000", SITE_URL: "http://localhost:3000/" });
  id = await addAccount(t.db, "sem-1-w3-cross@example.org", "cross-pass", "sem-1-w3 Cross");
}, 60_000);
afterAll(async () => { await t?.close(); });

const signIn = (headers: Record<string, string>, url = "/sign-in") =>
  attempt(request(t.app), { email: "sem-1-w3-cross@example.org", password: "cross-pass" }, { url, headers });
const lastLogin = async () => (await t.db.sql.query("SELECT last_login FROM accounts WHERE id = $1", [id])).rows[0].last_login;

describe("[A8] [QR-24] the cross-site check", () => {
  const refused: Array<[string, Record<string, string>]> = [
    ["another origin", { Origin: "http://localhost:8481" }],
    ["the null origin", { Origin: "null" }],
    ["the site's host on another port", { Origin: "http://localhost:3001" }],
    ["https for an http site", { Origin: "https://localhost:3000" }],
    ["Sec-Fetch-Site cross-site", { "Sec-Fetch-Site": "cross-site" }],
    ["Sec-Fetch-Site same-site", { "Sec-Fetch-Site": "same-site" }],
    ["the right origin but same-site", { Origin: "http://localhost:3000", "Sec-Fetch-Site": "same-site" }],
  ];

  it("[A8] [QR-24] refuses a sign-in sent from another site with 403 and one line of plain text, signing nobody in", async () => {
    for (const [name, headers] of refused) {
      const res = await signIn(headers);
      expect(res.status, name).toBe(403);
      expect(res.headers["content-type"], name).toMatch(/^text\/plain/);
      expect(res.text, name).toBe("Forbidden: this form was sent from another site.\n");
      expect(res.headers["set-cookie"], name).toBeUndefined();
      expect(res.headers["x-content-type-options"], name).toBe("nosniff");
      expect(res.headers["content-security-policy"], name).toMatch(/default-src 'self'/);
    }
    expect(await lastLogin()).toBeNull();
  });

  it("[A8] refuses the sign-in's data request and a submission to any other address alike", async () => {
    for (const url of ["/sign-in.data", "/bookings", "/cancel", "/nowhere"]) {
      const res = await signIn({ Origin: "http://localhost:8481" }, url);
      expect(res.status, url).toBe(403);
      expect(res.text, url).toBe("Forbidden: this form was sent from another site.\n");
    }
    expect(await lastLogin()).toBeNull();
  });

  it("[A8] accepts a submission from the site itself, or one with neither header (an old browser)", async () => {
    // The Host is the site's, as it is when the browser reached the configured address (React Router compares the two).
    const accepted: Array<Record<string, string>> = [{ Origin: "http://localhost:3000", "Sec-Fetch-Site": "same-origin", Host: "localhost:3000" }, { "Sec-Fetch-Site": "none" }, {}];
    for (const headers of accepted) {
      const res = await signIn(headers);
      expect(res.status, JSON.stringify(headers)).toBe(302);
    }
    expect(await lastLogin()).not.toBeNull();
  });

  it("[A8] does not refuse a page opened from another site's link (GET)", async () => {
    const res = await request(t.app).get("/").set("Origin", "http://localhost:8481").set("Sec-Fetch-Site", "cross-site");
    expect(res.status).toBe(200);
    expect(signedInName(res.text)).toBe("");
  });
});
