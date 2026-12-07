// Every page's failure answers (F-04.03): the database cannot be reached (A21, QR-05), any other failure (A22, QR-07),
// an address that is no page (A25, S-04.03.10), a malformed address (A22), and the site icon (A30). Each answer keeps
// the security headers (A18).
import { createHmac } from "node:crypto";
import { createServer, type Server } from "node:net";
import { readFileSync } from "node:fs";
import path from "node:path";
import request from "supertest";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { startApp, type TestApp } from "../support/app";
import { DB_SERVER_URL, freshDb, testEnv, type TestDb } from "../support/db";
import { addAccount, attempt } from "../support/signIn";
import { stallableProxyTo } from "../support/stallProxy";
import { uncaughtDuring } from "../support/uncaught";

type Pool = typeof import("../../server/db/pool.server");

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

  it("[A22] [A36] the failure page before the pages and the one inside them show the same title and main part", async () => {
    const part = (html: string) => [/<title>[^<]*<\/title>/.exec(html)?.[0], /<main>.*<\/main>/s.exec(html)?.[0]];
    await t.db.sql.query("ALTER TABLE seminars RENAME TO seminars_sem_1_g2_gone");
    let inside: request.Response;
    try {
      inside = await request(t.app).get("/");
    } finally {
      await t.db.sql.query("ALTER TABLE seminars_sem_1_g2_gone RENAME TO seminars");
    }
    await t.db.sql.query("ALTER TABLE session RENAME TO session_sem_1_g2_gone");
    let before: request.Response;
    try {
      before = await request(t.app).get("/").set("Cookie", signedSessionCookie("sem-1-g2-session-id"));
    } finally {
      await t.db.sql.query("ALTER TABLE session_sem_1_g2_gone RENAME TO session");
    }
    expect([inside.status, before.status]).toEqual([500, 500]);
    expect(part(inside.text)).toEqual(["<title>Error - sem-1-w7 Site</title>", `<main><h1>Error</h1><p>${FAILED}</p></main>`]);
    expect(part(before.text)).toEqual(part(inside.text));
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

describe("[A21] [S-04.03.01] a database that stops answering on an open connection", () => {
  let t: TestApp | undefined;
  let own: TestDb | undefined;
  let proxy: Awaited<ReturnType<typeof stallableProxyTo>> | undefined;
  afterEach(async () => {
    await t?.close();
    await proxy?.close();
    await own?.drop();
    t = proxy = own = undefined;
  });

  /** The application on its own database through a proxy that can stop answering, after one page has been served. */
  async function servedOnePage() {
    own = await freshDb();
    const url = new URL(own.url);
    proxy = await stallableProxyTo({ host: url.hostname, port: Number(url.port) });
    url.hostname = "127.0.0.1";
    url.port = String(proxy.port);
    t = await startApp({ DATABASE_URL: url.toString(), DEBUG: "false" });
    const pool = await t.load<Pool>("./server/db/pool.server.ts");
    expect((await request(t.app).get("/")).status).toBe(200);
    expect(pool.db().idleCount).toBeGreaterThan(0);
    return pool;
  }

  it("[A21] [QR-05] answers a page with the database sentence once a query passes the limit, and keeps no stuck connection", async () => {
    const pool = await servedOnePage();
    expect(pool.QUERY_LIMIT_MS).toBe(10_000);
    proxy!.stall();
    const started = performance.now();
    const res = await request(t!.app).get("/");
    const took = performance.now() - started;
    expect(res.status).toBe(200);
    expect(res.text).toBe(SENTENCE);
    expect(took).toBeGreaterThanOrEqual(pool.QUERY_LIMIT_MS - 50);
    // A first visit's session is saved too (A6): on a database that stops answering, that save waits for the 5 s
    // limit on opening a connection, so the page ends within the two limits together.
    expect(took).toBeLessThan(pool.QUERY_LIMIT_MS + 5_000 + 2_000);
    expect(pool.db().totalCount).toBe(0);
  }, 30_000);

  it("[A21] [A33] a transaction whose connection is lost fails with the loss, raises no uncaught error, and its connection is discarded", async () => {
    const pool = await servedOnePage();
    proxy!.cutOn("sem_1_g2_lost");
    const uncaught = await uncaughtDuring(async () => {
      await expect(pool.withTransaction((tx) => tx.query("SELECT 'sem_1_g2_lost'"))).rejects.toThrow("Connection terminated unexpectedly");
    });
    expect(uncaught).toEqual([]);
    expect(pool.db().totalCount).toBe(0);
  }, 30_000);

  it("[A33] a transaction whose query passes the limit fails once, within the limit, and its connection is discarded", async () => {
    const pool = await servedOnePage();
    proxy!.stall();
    const started = performance.now();
    await expect(pool.withTransaction((tx) => tx.query("SELECT 1"))).rejects.toThrow("Query read timeout");
    const took = performance.now() - started;
    expect(took).toBeLessThan(pool.QUERY_LIMIT_MS + 2_000);
    expect(pool.db().totalCount).toBe(0);
  }, 30_000);
});


describe("[A21] [S-04.03.01] the database is lost after the settings read, during the page's own work", () => {
  let t: TestApp | undefined;
  let own: TestDb | undefined;
  let proxy: Awaited<ReturnType<typeof stallableProxyTo>> | undefined;
  let seminar = 0;
  afterEach(async () => {
    await t?.close();
    await proxy?.close();
    await own?.drop();
    t = proxy = own = undefined;
  });

  /** The application on its own database through a proxy, with a member signed in and one open seminar. */
  async function ready() {
    own = await freshDb();
    const url = new URL(own.url);
    proxy = await stallableProxyTo({ host: url.hostname, port: Number(url.port) });
    url.hostname = "127.0.0.1";
    url.port = String(proxy.port);
    t = await startApp({ DATABASE_URL: url.toString(), DEBUG: "false", SIGNIN_ADDRESS_LIMIT: "100000" });
    await addAccount(own, "sem-1-g2-member@example.org", "sem-1-g2-pass", "sem-1-g2 Member");
    const { rows } = await own.sql.query(
      "INSERT INTO seminars (title, description, seminar_date, start_time, room, capacity) VALUES ('sem-1-g2 Seminar', '', '2099-06-10', '10:00', 'sem-1-g2 Room', 30) RETURNING id",
    );
    seminar = rows[0].id as number;
    const agent = request.agent(t.app);
    const signIn = await attempt(agent, { email: "sem-1-g2-member@example.org", password: "sem-1-g2-pass" });
    expect(signIn.status, signIn.text.slice(0, 300)).toBe(302);
    return agent;
  }

  // Each request reads the settings first (they succeed); the connection is then cut when the page's own query is sent.
  // [title, a text of the query to cut at, the request]
  const cases: [string, string, (a: request.Agent) => request.Test][] = [
    ["[A21] [QR-05] the list: a connection lost during the page's own query gives only the sentence, status 200", "FROM seminars s", (a) => a.get("/")],
    ["[A21] [QR-05] a seminar's booking page: a connection lost during the page's own query gives only the sentence, status 200", "FROM seminars WHERE id", (a) => a.get(`/seminars/${seminar}`)],
    ["[A21] [QR-05] a booking post: a connection lost during the page's own query gives only the sentence, status 200", "FOR UPDATE", (a) => a.post("/bookings").type("form").send({ seminar: String(seminar), dietary: "" })],
    ["[A21] [QR-05] the cancel page: a connection lost during the page's own query gives only the sentence, status 200", "FROM signups g JOIN", (a) => a.get(`/cancel?token=${"A".repeat(43)}`)],
    ["[A21] [QR-05] a cancel post: a connection lost during the page's own query gives only the sentence, status 200", "UPDATE signups g", (a) => a.post("/cancel").type("form").send({ token: "A".repeat(43) })],
    ["[A21] [QR-05] a sign-in post: a connection lost during the page's own query gives only the sentence, status 200", "FROM accounts", (a) => attempt(a, { email: "sem-1-g2-member@example.org", password: "sem-1-g2-pass" })],
    ["[A21] [QR-05] a page's data request: a connection lost during the page's own query gives only the sentence, status 200", "FROM seminars WHERE id", (a) => a.get(`/seminars/${seminar}.data`)],
  ];
  for (const [title, query, send] of cases) {
    it(title, async () => {
      const agent = await ready();
      proxy!.cutOn(query);
      const res = await send(agent);
      expect(res.status).toBe(200);
      expect(res.headers["content-type"]).toMatch(/^text\/html; charset=utf-8/);
      expect(res.text).toBe(SENTENCE);
      expectSecurityHeaders(res);
    }, 60_000);
  }

  it("[A21] [QR-05] the page's own query passing the query limit gives only the sentence, and the connection is discarded", async () => {
    const agent = await ready();
    const pool = await t!.load<Pool>("./server/db/pool.server.ts");
    proxy!.stallOn("FROM seminars s");
    const res = await agent.get("/");
    expect(res.status).toBe(200);
    expect(res.text).toBe(SENTENCE);
    expect(pool.db().totalCount).toBe(0);
  }, 60_000);
});
