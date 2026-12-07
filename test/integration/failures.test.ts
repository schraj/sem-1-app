// Every page's failure answers (F-04.03): the database cannot be reached (A21, QR-05), any other failure (A22, QR-07),
// an address that is no page (A25, S-04.03.10), a malformed address (A22), and the site icon (A30). Each answer keeps
// the security headers (A18).
import { createHmac } from "node:crypto";
import { createServer, type Server } from "node:net";
import { readFileSync } from "node:fs";
import path from "node:path";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startApp, type TestApp } from "../support/app";
import { DB_SERVER_URL, testEnv } from "../support/db";

const SENTENCE = "Database not available. Please try again later.";
const FAILED = "Sorry, the request could not be completed.";
const SECRET = testEnv("").SESSION_SECRET!;

/** A session cookie as express-session signs it, so the session store is asked for it. */
function signedSessionCookie(sid: string) {
  const sig = createHmac("sha256", SECRET).update(sid).digest("base64").replace(/=+$/, "");
  return `sid=${encodeURIComponent(`s:${sid}.${sig}`)}`;
}

/** The failure page before the pages (A22): a whole document in the site's layout, with its stylesheet and icon. */
function expectFailurePageInLayout(html: string, siteName: string, contact: string) {
  expect(html).toMatch(/^<!DOCTYPE html><html lang="en">/);
  expect(html).toMatch(/<\/html>$/);
  expect(html).toContain(`<title>Error - ${siteName}</title>`);
  expect(html).toMatch(/<link rel="stylesheet" href="[^"]*pico\.classless[^"]*\.css"\/>/);
  expect(html).toContain('<link rel="icon" href="/favicon.ico" type="image/x-icon"/>');
  expect(html).toContain(`<body><header><nav><ul><li><a href="/">${siteName}</a></li></ul><ul></ul></nav></header>`);
  expect(html).toContain(`<main><h1>Error</h1><p>${FAILED}</p></main>`);
  expect(html).toContain(`<footer><small>Questions about a seminar? Contact ${contact}</small></footer></body>`);
}

function expectSecurityHeaders(res: request.Response) {
  expect(res.headers["content-security-policy"] ?? "").toMatch(/default-src 'self'/);
  expect(res.headers["x-frame-options"]).toBe("DENY");
  expect(res.headers["x-content-type-options"]).toBe("nosniff");
}

describe("[A21] [QR-05] [S-04.03.01] the database cannot be reached", () => {
  // Port 1 on this machine refuses every connection; the second address names a database that does not exist.
  const closedPort = "postgres://seminars:nobody@127.0.0.1:1/seminars";
  const missingDb = `${DB_SERVER_URL.replace(/\/[^/]*$/, "")}/sem_1_w7_no_such_database`;
  const apps: TestApp[] = [];
  const start = async (env: Record<string, string>) => {
    const t = await startApp(env);
    apps.push(t);
    return t;
  };
  afterAll(async () => { for (const t of apps) await t.close(); });

  it("[A21] [QR-05] answers every page with only the sentence, status 200, headers kept", async () => {
    const t = await start({ DATABASE_URL: closedPort, DEBUG: "false" });
    for (const [method, address] of [["get", "/"], ["get", "/sign-in"], ["post", "/sign-in"], ["get", "/sign-out"]] as const) {
      const res = await request(t.app)[method](address).type("form").send(method === "post" ? "email=a%40b.c&password=x" : "");
      expect(res.status, address).toBe(200);
      expect(res.headers["content-type"], address).toMatch(/^text\/html; charset=utf-8/);
      expect(res.text, address).toBe(SENTENCE);
      expectSecurityHeaders(res);
    }
  }, 60_000);

  it("[A21] [QR-05] answers the same when the session store is the first to fail (a request with a session cookie)", async () => {
    const t = await start({ DATABASE_URL: closedPort, DEBUG: "false" });
    const res = await request(t.app).get("/").set("Cookie", signedSessionCookie("sem-1-w7-session-id"));
    expect(res.status).toBe(200);
    expect(res.text).toBe(SENTENCE);
    expectSecurityHeaders(res);
  }, 60_000);

  it("[A21] [QR-05] answers the same when the database does not exist", async () => {
    const t = await start({ DATABASE_URL: missingDb, DEBUG: "false" });
    const res = await request(t.app).get("/");
    expect(res.status).toBe(200);
    expect(res.text).toBe(SENTENCE);
  }, 60_000);

  it("[A21] [S-04.01.09] the error text is shown as text: markup in it is escaped, never run", async () => {
    const t = await start({ DATABASE_URL: `${DB_SERVER_URL.replace(/\/[^/]*$/, "")}/${encodeURIComponent("sem_1_w7_<b>x")}`, DEBUG: "true" });
    const res = await request(t.app).get("/");
    expect(res.status).toBe(200);
    expect(res.text).toContain("sem_1_w7_&lt;b&gt;x");
    expect(res.text).not.toContain("<b>");
  }, 60_000);

  it("[A21] a database that takes the connection and never answers gives the sentence after the connect timeout", async () => {
    const silent: Server = createServer(() => undefined);
    await new Promise<void>((done) => silent.listen(0, "127.0.0.1", done));
    try {
      const port = (silent.address() as { port: number }).port;
      const t = await start({ DATABASE_URL: `postgres://seminars:nobody@127.0.0.1:${port}/seminars`, DEBUG: "false" });
      const began = Date.now();
      const res = await request(t.app).get("/");
      expect(res.status).toBe(200);
      expect(res.text).toBe(SENTENCE);
      expect(Date.now() - began).toBeLessThan(15_000);
    } finally {
      silent.close();
    }
  }, 60_000);

  it("[A21] [S-04.01.09] with the debug setting on, the error text comes first, as text", async () => {
    const t = await start({ DATABASE_URL: missingDb, DEBUG: "true" });
    const res = await request(t.app).get("/");
    expect(res.status).toBe(200);
    expect(res.text.endsWith(SENTENCE)).toBe(true);
    const errorText = res.text.slice(0, -SENTENCE.length);
    expect(errorText).toContain("sem_1_w7_no_such_database");
    expect(errorText).not.toMatch(/[<>]/);
  }, 60_000);
});

describe("[A22] [QR-07] [S-04.03.02] any other failure", () => {
  let t: TestApp;
  beforeAll(async () => {
    t = await startApp({ DEBUG: "false" });
    await t.db.sql.query(`INSERT INTO settings (name, value) VALUES ('site_name', 'sem-1-w7 Site'), ('contact_email', 'sem-1-w7@example.org')`);
  }, 60_000);
  afterAll(async () => { await t?.close(); });

  it("[A22] [QR-07] a failing query in a reachable database gives status 500 and a whole page in the layout (B-19 fixed)", async () => {
    await t.db.sql.query("ALTER TABLE seminars RENAME TO seminars_sem_1_w7_gone");
    try {
      const res = await request(t.app).get("/");
      expect(res.status).toBe(500);
      expect(res.text).toMatch(/^<!DOCTYPE html>/);
      expect(res.text).toContain("<title>Error - sem-1-w7 Site</title>");
      expect(res.text).toContain("<h1>Error</h1>");
      expect(res.text).toContain(`<p>${FAILED}</p>`);
      expect(res.text).toContain("Questions about a seminar? Contact <!-- -->sem-1-w7@example.org");
      expect(res.text).toMatch(/<\/html>$/);
      expect(res.text).not.toContain(SENTENCE);
      expectSecurityHeaders(res);
    } finally {
      await t.db.sql.query("ALTER TABLE seminars_sem_1_w7_gone RENAME TO seminars");
    }
  });

  it("[A22] [QR-07] a failure before the pages (the session store's table missing) gives status 500 and a whole page", async () => {
    await t.db.sql.query("ALTER TABLE session RENAME TO session_sem_1_w7_gone");
    try {
      const res = await request(t.app).get("/").set("Cookie", signedSessionCookie("sem-1-w7-session-id"));
      expect(res.status).toBe(500);
      expectFailurePageInLayout(res.text, "sem-1-w7 Site", "sem-1-w7@example.org");
      expect(res.text).not.toContain(SENTENCE);
      expectSecurityHeaders(res);
    } finally {
      await t.db.sql.query("ALTER TABLE session_sem_1_w7_gone RENAME TO session");
    }
  });

  it("[A22] [QR-07] a failure before the pages when the settings cannot be read either shows the shipped name and contact", async () => {
    await t.db.sql.query("ALTER TABLE session RENAME TO session_sem_1_w7_gone");
    await t.db.sql.query("ALTER TABLE settings RENAME TO settings_sem_1_w7_gone");
    try {
      const res = await request(t.app).get("/").set("Cookie", signedSessionCookie("sem-1-w7-session-id"));
      expect(res.status).toBe(500);
      expectFailurePageInLayout(res.text, "Staff Development Seminars", "staffdev@example.org");
    } finally {
      await t.db.sql.query("ALTER TABLE settings_sem_1_w7_gone RENAME TO settings");
      await t.db.sql.query("ALTER TABLE session_sem_1_w7_gone RENAME TO session");
    }
  });

  it("[A22] a malformed address keeps its client-error status (400), not 500", async () => {
    const res = await request(t.app).get("/%E0%A4%A");
    expect(res.status).toBe(400);
    expect(res.text).toBe("Bad request");
    expectSecurityHeaders(res);
  });

  it("[A25] [S-04.03.10] an address that is no page answers 404 with a whole page in the layout", async () => {
    const res = await request(t.app).get("/sem-1-w7-no-such-page");
    expect(res.status).toBe(404);
    expect(res.text).toContain("<title>Not found - sem-1-w7 Site</title>");
    expect(res.text).toContain("<h1>Not found</h1>");
    expect(res.text).toContain("Questions about a seminar? Contact <!-- -->sem-1-w7@example.org");
    expectSecurityHeaders(res);
  });

  it("[A25] [S-04.03.10] files that are not pages are not served: each answers 404 (B-21 fixed)", async () => {
    for (const address of ["/setup/schema.sql", "/setup/reset.php", "/setup/", "/README.txt", "/includes/footer.php", "/includes/header.php", "/config.php", "/seminars.db"]) {
      const res = await request(t.app).get(address);
      expect(res.status, address).toBe(404);
      expect(res.text, address).not.toContain("CREATE TABLE");
    }
  });
});

describe("[A30] [QR-23] the site icon", () => {
  let t: TestApp;
  beforeAll(async () => { t = await startApp({ DEBUG: "false" }); }, 60_000);
  afterAll(async () => { await t?.close(); });

  it("[A30] every page names the one site icon, at the browser's default icon address", async () => {
    for (const address of ["/", "/sign-in", "/sem-1-w7-no-such-page"]) {
      const res = await request(t.app).get(address);
      expect(res.text.match(/<link [^>]*rel="icon"[^>]*>/g)?.map((l) => l.replace(/ nonce="[^"]*"/, "")), address).toEqual([
        '<link rel="icon" href="/favicon.ico" type="image/x-icon"/>',
      ]);
    }
  });

  it("[A30] the built application serves the icon at /favicon.ico from its own origin", async () => {
    const { createApp } = await t.load<typeof import("../../server/app")>("./server/app.ts");
    const app = createApp({ staticDir: path.resolve("public") });
    const res = await request(app).get("/favicon.ico").buffer(true);
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/^image\//);
    expect(Buffer.compare(res.body as Buffer, readFileSync("public/favicon.ico"))).toBe(0);
    expectSecurityHeaders(res);
  });
});
