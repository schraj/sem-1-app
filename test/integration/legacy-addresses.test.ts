// Legacy's three page addresses (DR-15, A38): a bookmark of the list, the sign-in page or a booking page answers with a
// permanent redirect to the new address, for GET and HEAD only. The Location is a path on this site, never built from
// a request header (A17), and carries the redirect's security headers (A18). Every other legacy file, old cancel
// links included, still answers "not found" (DR-11, D-08).
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startApp, type TestApp } from "../support/app";
import { addAccount, attempt } from "../support/signIn";

let t: TestApp;
let seminarId: number;
beforeAll(async () => {
  t = await startApp({ SIGNIN_ADDRESS_LIMIT: "100000" });
  await t.db.sql.query(`INSERT INTO settings (name, value) VALUES ('site_name', 'sem-1-ansC Site'), ('contact_email', 'sem-1-ansC@example.org')`);
  await addAccount(t.db, "sem-1-ansC-member@example.org", "member-pass", "sem-1-ansC Member");
  const { rows } = await t.db.sql.query(
    "INSERT INTO seminars (title, description, seminar_date, start_time, room, capacity) VALUES ('sem-1-ansC Seminar', 'About it.', '2099-07-10', '15:00', 'sem-1-ansC Room', 30) RETURNING id",
  );
  seminarId = rows[0].id as number;
}, 60_000);
afterAll(async () => { await t?.close(); });

async function signedIn() {
  const agent = request.agent(t.app);
  const res = await attempt(agent, { email: "sem-1-ansC-member@example.org", password: "member-pass", next: "/" });
  expect(res.status).toBe(302);
  return agent;
}

/** A Location that stays on this site: one leading slash, no scheme, no host. */
function expectSitePath(location: string | undefined, label: string) {
  expect(location, label).toMatch(/^\/(?![/\\])/);
  expect(location, label).not.toMatch(/:\/\/|evil/i);
}

describe("[A38] [A17] legacy's page addresses redirect permanently to the new ones", () => {
  it("[A38] [S-02.01.01] /index.php answers 301 to the list, whatever its query", async () => {
    for (const address of ["/index.php", "/index.php?x=1", "//index.php"]) {
      let res = await request(t.app).get(address);
      if (address.startsWith("//")) {
        expect(res.status, address).toBe(308);
        res = await request(t.app).get(res.headers.location!);
      }
      expect(res.status, address).toBe(301);
      expect(res.headers.location, address).toBe("/");
    }
  });

  it("[A38] [S-01.01.10] /login.php answers 301 to /sign-in with its query carried over, so a next in the address still works", async () => {
    const bare = await request(t.app).get("/login.php");
    expect(bare.status).toBe(301);
    expect(bare.headers.location).toBe("/sign-in");
    const withNext = await request(t.app).get(`/login.php?next=%2Fseminars%2F${seminarId}&x=1`);
    expect(withNext.status).toBe(301);
    expect(withNext.headers.location).toBe(`/sign-in?next=%2Fseminars%2F${seminarId}&x=1`);
    const form = await request(t.app).get(withNext.headers.location!);
    expect(form.status).toBe(200);
    expect(form.text).toContain(`<input type="hidden" name="next" value="/seminars/${seminarId}"/>`);
  });

  it("[A38] [S-03.01.01] /signup.php?id= answers 301 to that seminar's booking page, which shows it to a signed-in member", async () => {
    const agent = await signedIn();
    const res = await agent.get(`/signup.php?id=${seminarId}`);
    expect(res.status).toBe(301);
    expect(res.headers.location).toBe(`/seminars/${seminarId}`);
    const page = await agent.get(res.headers.location!);
    expect(page.status).toBe(200);
    expect(page.text).toContain("<h1>sem-1-ansC Seminar</h1>");
  });

  it("[A38] [S-03.01.02] the id is handed to the booking page as given, so its own reading of the number decides", async () => {
    const agent = await signedIn();
    const leading = await agent.get(`/signup.php?id=${seminarId}abc`);
    expect(leading.headers.location).toBe(`/seminars/${seminarId}abc`);
    expect((await agent.get(leading.headers.location!)).text).toContain("<h1>sem-1-ansC Seminar</h1>");
    // As PHP reads a repeated parameter, the last one counts.
    const repeated = await agent.get(`/signup.php?id=999999&id=${seminarId}`);
    expect(repeated.headers.location).toBe(`/seminars/${seminarId}`);
  });

  it("[A38] [S-03.01.02] a missing, empty or unreadable id ends at the list, as an unknown seminar does", async () => {
    const agent = await signedIn();
    for (const [address, location] of [
      ["/signup.php", "/seminars"],
      ["/signup.php?id=", "/seminars"],
      ["/signup.php?x=1", "/seminars"],
      ["/signup.php?id=abc", "/seminars/abc"],
      ["/signup.php?id=//evil.example", "/seminars/%2F%2Fevil.example"],
      ["/signup.php?id=999999", "/seminars/999999"],
    ] as const) {
      const res = await agent.get(address);
      expect(res.status, address).toBe(301);
      expect(res.headers.location, address).toBe(location);
      const next = await agent.get(location);
      expect(next.status, address).toBe(302);
      expect(next.headers.location, address).toBe("/");
    }
  });

  it("[A38] [A1] a signed-out bookmark of a booking page leads to sign-in and back to that booking page", async () => {
    const res = await request(t.app).get(`/signup.php?id=${seminarId}`);
    expect(res.status).toBe(301);
    const page = await request(t.app).get(res.headers.location!);
    expect(page.status).toBe(302);
    expect(page.headers.location).toBe(`/sign-in?next=%2Fseminars%2F${seminarId}`);
  });

  it("[A38] HEAD is redirected as GET is, with no body", async () => {
    for (const [address, location] of [["/index.php", "/"], ["/login.php?next=%2F", "/sign-in?next=%2F"], [`/signup.php?id=7`, "/seminars/7"]] as const) {
      const res = await request(t.app).head(address);
      expect(res.status, address).toBe(301);
      expect(res.headers.location, address).toBe(location);
      expect(res.text ?? "", address).toBe("");
    }
  });

  it("[A38] [A17] the Location is a path on this site, never built from the Host or forwarded headers", async () => {
    for (const address of ["/index.php", "/login.php?next=%2F", "/signup.php?id=7"]) {
      const res = await request(t.app).get(address).set("Host", "evil.example").set("X-Forwarded-Host", "evil.example").set("X-Forwarded-Proto", "https");
      expect(res.status, address).toBe(301);
      expectSitePath(res.headers.location, address);
    }
  });

  it("[A38] [A17] no old address becomes an open redirect", async () => {
    for (const address of [
      "/signup.php?id=//evil.example",
      "/signup.php?id=/%5Cevil.example",
      "/signup.php?id=https://evil.example/",
      "/signup.php?id=%2F%2Fevil.example",
      "/signup.php?id=7/../../evil.example",
      "/signup.php?id=%0d%0aLocation:%20https://evil.example",
    ]) {
      const res = await request(t.app).get(address);
      expect(res.status, address).toBe(301);
      expect(res.headers.location, address).toMatch(/^\/seminars\/[^/\\]*$/);
      expect(res.headers.location, address).not.toMatch(/[\r\n]/);
    }
    // The query of /login.php is carried as it is, behind /sign-in?: a path on this site; the sign-in checks the
    // destination before following it (A7).
    for (const address of ["/login.php?next=//evil.example", "/login.php?next=https://evil.example", "/login.php?next=%2F%2Fevil.example"]) {
      const res = await request(t.app).get(address);
      expect(res.status, address).toBe(301);
      expect(res.headers.location, address).toMatch(/^\/sign-in\?/);
    }
    const agent = request.agent(t.app);
    const form = await agent.get("/sign-in?next=https://evil.example");
    expect(form.status).toBe(200);
    const signedIn = await attempt(agent, { email: "sem-1-ansC-member@example.org", password: "member-pass", next: "https://evil.example" }, { url: "/sign-in?next=https%3A%2F%2Fevil.example" });
    expect(signedIn.status).toBe(302);
    expect(signedIn.headers.location).toBe("/");
  });

  it("[A38] [A18] the redirect carries the security headers and sets no session cookie", async () => {
    const res = await request(t.app).get("/login.php");
    expect(res.status).toBe(301);
    expect(res.headers["content-security-policy"]).toBeTruthy();
    expect(res.headers["x-frame-options"]).toBe("DENY");
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["set-cookie"]).toBeUndefined();
  });
});

describe("[A38] [S-04.03.10] what is not redirected", () => {
  it("[A38] old cancel links, sign-out and every other legacy file still answer not found", async () => {
    for (const address of ["/cancel.php?id=1", "/cancel.php", "/logout.php", "/config.php", "/setup/reset.php", "/includes/header.php", "/INDEX.PHP", "/Login.php", "/index.php/", "/signup.php/7", "/index.phpx"]) {
      const res = await request(t.app).get(address);
      expect(res.status, address).toBe(404);
      expect(res.text, address).toContain("<h1>Not found</h1>");
    }
  });

  // As any unknown address answers a form today: React Router's 405, shown as the failure page.
  it("[A38] a form sent to an old address is not redirected: it gets the 405 answer any unknown address gives a form", async () => {
    for (const address of ["/index.php", "/login.php", "/signup.php", "/signup.php?id=7"]) {
      const res = await request(t.app).post(address).type("form").send({ email: "sem-1-ansC-member@example.org", password: "member-pass", id: "7" });
      expect(res.status, address).toBe(405);
      expect(res.headers.location, address).toBeUndefined();
      expect(res.text, address).toContain("<h1>Error</h1>");
    }
  });
});
