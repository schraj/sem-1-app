// Signing out (F-01.02) and the header's user box (F-01.03): the session ends on the server (A5), sign-out needs no
// session (A1), its redirect is a path (A17), the header says who is signed in (A25).
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startApp, type TestApp } from "../support/app";
import { addAccount, attempt, signedInName } from "../support/signIn";

let t: TestApp;
const ids = {} as Record<"member" | "renamed" | "markup", number>;
beforeAll(async () => {
  t = await startApp({ SIGNIN_ADDRESS_LIMIT: "100000" });
  await t.db.sql.query(`INSERT INTO settings (name, value) VALUES ('site_name', 'sem-1-w4 Site'), ('contact_email', 'sem-1-w4@example.org')`);
  ids.member = await addAccount(t.db, "sem-1-w4-member@example.org", "member-pass", "sem-1-w4 Member");
  ids.renamed = await addAccount(t.db, "sem-1-w4-renamed@example.org", "renamed-pass", "sem-1-w4 Before");
  ids.markup = await addAccount(t.db, "sem-1-w4-markup@example.org", "markup-pass", "sem-1-w4 <b>Bold</b> & Co");
}, 60_000);
afterAll(async () => { await t?.close(); });

/** A browser signed in as this account: an agent that keeps cookies, and the cookie it holds. */
async function signedIn(email: string, password: string) {
  const agent = request.agent(t.app);
  const res = await attempt(agent, { email, password, next: "/" });
  expect(res.status).toBe(302);
  const cookie = (res.headers["set-cookie"] as unknown as string[]).find((c) => c.startsWith("sid="))!.split(";")[0]!;
  return { agent, cookie };
}
const sessionRows = async () => Number((await t.db.sql.query("SELECT count(*) AS n FROM session")).rows[0].n);
const sidOf = (cookie: string) => decodeURIComponent(cookie.slice("sid=".length)).replace(/^s:/, "").split(".")[0];

describe("[A5] [S-01.02.01] signing out ends the sign-in on the server", () => {
  it("[A5] [S-01.02.01] deletes the session row and goes to the list with no message", async () => {
    const { agent, cookie } = await signedIn("sem-1-w4-member@example.org", "member-pass");
    const sid = sidOf(cookie);
    expect((await t.db.sql.query("SELECT 1 FROM session WHERE sid = $1", [sid])).rowCount).toBe(1);
    const res = await agent.get("/sign-out");
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe("/");
    expect(res.text).toBe("");
    expect((await t.db.sql.query("SELECT 1 FROM session WHERE sid = $1", [sid])).rowCount).toBe(0);
    const list = await agent.get("/");
    expect(list.status).toBe(200);
    expect(signedInName(list.text)).toBe("");
    expect(list.text).toContain('<a href="/sign-in">Sign in</a>');
  });

  it("[A5] [S-01.02.01] the cookie held before signing out is not signed in when presented again", async () => {
    const { agent, cookie } = await signedIn("sem-1-w4-member@example.org", "member-pass");
    await agent.get("/sign-out");
    const replay = await request(t.app).get("/").set("Cookie", cookie);
    expect(replay.status).toBe(200);
    expect(signedInName(replay.text)).toBe("");
    expect(replay.text).not.toContain("sem-1-w4 Member");
  });

  it("[A5] [S-01.02.01] signing out does not change the account's count of wrong passwords", async () => {
    const { agent } = await signedIn("sem-1-w4-member@example.org", "member-pass");
    await attempt(agent, { email: "sem-1-w4-member@example.org", password: "wrong" });
    await attempt(agent, { email: "sem-1-w4-member@example.org", password: "wrong again" });
    const before = (await t.db.sql.query("SELECT failed_logins, last_failed FROM accounts WHERE id = $1", [ids.member])).rows[0];
    expect(before.failed_logins).toBe(2);
    await agent.get("/sign-out");
    const after = (await t.db.sql.query("SELECT failed_logins, last_failed FROM accounts WHERE id = $1", [ids.member])).rows[0];
    expect(after).toEqual(before);
    await attempt(request(t.app), { email: "sem-1-w4-member@example.org", password: "member-pass" });
  });
});

describe("[A1] [S-01.02.01] signing out needs no session and no confirmation", () => {
  it("[A1] [S-01.02.01] signing out when not signed in simply goes to the list", async () => {
    const res = await request(t.app).get("/sign-out");
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe("/");
  });

  it("[A1] [S-01.02.01] a sign-out link followed from another site signs out, with no cross-site check (B-06 kept)", async () => {
    const { cookie } = await signedIn("sem-1-w4-member@example.org", "member-pass");
    const before = await sessionRows();
    const res = await request(t.app)
      .get("/sign-out")
      .set("Cookie", cookie)
      .set("Origin", "http://evil.example")
      .set("Sec-Fetch-Site", "cross-site");
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe("/");
    expect(await sessionRows()).toBe(before - 1);
    expect(signedInName((await request(t.app).get("/").set("Cookie", cookie)).text)).toBe("");
  });

  it("[A1] [S-01.03.02] the list and the sign-in form open without sign-in", async () => {
    expect((await request(t.app).get("/")).status).toBe(200);
    expect((await request(t.app).get("/sign-in")).status).toBe(200);
  });
});

describe("[A17] the redirect after signing out", () => {
  it("[A17] names the path only and never uses a request header", async () => {
    const res = await request(t.app).get("/sign-out").set("Host", "evil.example").set("X-Forwarded-Host", "evil.example");
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe("/");
  });
});

describe("[A25] [S-01.03.01] the header says who is signed in", () => {
  it("[A25] [S-01.03.01] shows Signed in as <name> | Sign out when signed in, and Sign in otherwise", async () => {
    const anonymous = await request(t.app).get("/");
    expect(anonymous.text).toContain('<a href="/sign-in">Sign in</a>');
    expect(anonymous.text).not.toContain("Signed in as");
    expect(anonymous.text).not.toContain("/sign-out");
    const { agent } = await signedIn("sem-1-w4-member@example.org", "member-pass");
    for (const path of ["/", "/sign-in"]) {
      const page = (await agent.get(path)).text;
      expect(signedInName(page), path).toBe("sem-1-w4 Member");
      expect(page, path).toContain('<a href="/sign-out">Sign out</a>');
      expect(page, path).not.toContain('<a href="/sign-in">Sign in</a>');
    }
  });

  it("[A25] [S-01.03.01] shows the name as it was at sign-in, not a later change", async () => {
    const { agent } = await signedIn("sem-1-w4-renamed@example.org", "renamed-pass");
    await t.db.sql.query("UPDATE accounts SET name = 'sem-1-w4 After' WHERE id = $1", [ids.renamed]);
    expect(signedInName((await agent.get("/")).text)).toBe("sem-1-w4 Before");
    await agent.get("/sign-out");
    await attempt(agent, { email: "sem-1-w4-renamed@example.org", password: "renamed-pass" });
    expect(signedInName((await agent.get("/")).text)).toBe("sem-1-w4 After");
  });

  it("[A25] [S-01.03.01] shows markup in a name as plain text", async () => {
    const { agent } = await signedIn("sem-1-w4-markup@example.org", "markup-pass");
    const page = (await agent.get("/")).text;
    expect(signedInName(page)).toBe("sem-1-w4 &lt;b&gt;Bold&lt;/b&gt; &amp; Co");
    expect(page).not.toContain("<b>Bold</b>");
  });
});
