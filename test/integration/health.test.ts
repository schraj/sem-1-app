// GET /health (A20, QR-21; A24, DR-07): 200 only when PostgreSQL answers and the mail relay can be reached (and accepts
// the configured credentials, or offers no login when none are set); the relay's result reused for at most 30 s; the
// answer carries the security headers, sets no cookie, and names no host, address, user or secret.
import net, { type AddressInfo } from "node:net";
import request from "supertest";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { startApp, type TestApp } from "../support/app";
import { freshDb, type TestDb } from "../support/db";
import { startRelay, testCertificate, type TestRelay } from "../support/smtp";
import { verifyRelay } from "../../server/mail/transport.server";
import { relayWarningAtStart } from "../../server/mail/relayHealth.server";
import type { Config } from "../../server/config/config.server";

type Time = typeof import("../../server/time/time.server");
type Pool = typeof import("../../server/db/pool.server");
type DbHealth = typeof import("../../server/db/health.server");

/** A port nothing listens on: a relay or database that cannot be reached. */
const CLOSED_PORT = "1";

let t: TestApp | undefined;
let relay: TestRelay | undefined;
afterEach(async () => {
  await t?.close();
  await relay?.close();
  t = undefined;
  relay = undefined;
});

/** The application, its mail going to `smtpPort` as the local mail catcher's settings send it (no TLS required). */
async function appWithRelayAt(smtpPort: string | number, extra: Record<string, string> = {}): Promise<TestApp> {
  return startApp({ SMTP_HOST: "localhost", SMTP_PORT: String(smtpPort), SMTP_REQUIRE_TLS: "false", ...extra });
}

const probe = () => request(t!.app).get("/health");

describe("[A20] [QR-21] health answers 200 only when the database and the mail relay can both be reached", () => {
  it("[A20] [QR-21] answers 200 naming both checks as ok when PostgreSQL answers and the relay can be reached", async () => {
    relay = await startRelay();
    t = await appWithRelayAt(relay.port);
    const res = await probe();
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/^application\/json/);
    expect(res.text).toBe('{"status":"healthy","checks":{"database":"ok","mailRelay":"ok"}}');
  });

  it("[A20] [QR-21] answers 503 naming the database as failing when PostgreSQL cannot be reached", async () => {
    relay = await startRelay();
    t = await appWithRelayAt(relay.port, { DATABASE_URL: `postgres://seminars:seminars-local-only@localhost:${CLOSED_PORT}/seminars` });
    const res = await probe();
    expect(res.status).toBe(503);
    expect(res.text).toBe('{"status":"unhealthy","checks":{"database":"failing","mailRelay":"ok"}}');
  });

  it("[A20] [QR-21] answers 503 naming the mail relay as failing when the relay cannot be reached", async () => {
    t = await appWithRelayAt(CLOSED_PORT);
    const res = await probe();
    expect(res.status).toBe(503);
    expect(res.text).toBe('{"status":"unhealthy","checks":{"database":"ok","mailRelay":"failing"}}');
  });

  it("[A20] [A24] answers 503 when the relay offers authentication and no credentials are configured", async () => {
    relay = await startRelay({ offerAuth: true });
    t = await appWithRelayAt(relay.port);
    const res = await probe();
    expect(res.status).toBe(503);
    expect(res.text).toBe('{"status":"unhealthy","checks":{"database":"ok","mailRelay":"failing"}}');
  });
});

describe("[A20] [A24] the relay check is the relay as sending reaches it", () => {
  let cert: { key: string; cert: string };
  beforeAll(async () => {
    cert = await testCertificate();
  });
  const smtp = (port: number, over: Partial<Config["smtp"]> = {}): Config["smtp"] =>
    ({ host: "localhost", port, secure: false, requireTls: true, user: undefined, password: undefined, ...over });

  it("[A20] [A24] with credentials configured, the relay counts only when it accepts them", async () => {
    relay = await startRelay({ tls: cert, users: { "sem-1-w7b": "sem-1-w7b-secret" } });
    await expect(verifyRelay(smtp(relay.port, { user: "sem-1-w7b", password: "sem-1-w7b-secret" }), { ca: cert.cert })).resolves.toBeUndefined();
    await expect(verifyRelay(smtp(relay.port, { user: "sem-1-w7b", password: "wrong" }), { ca: cert.cert })).rejects.toThrow();
  });

  it("[A20] [A24] [QR-15] the check requires TLS as sending does: a relay without TLS fails it by default", async () => {
    relay = await startRelay();
    await expect(verifyRelay(smtp(relay.port))).rejects.toMatchObject({ code: "ETLS" });
    await expect(verifyRelay(smtp(relay.port, { requireTls: false }))).resolves.toBeUndefined();
  });

  it("[A24] warns at start when the relay offers authentication and no credentials are configured, and only then", async () => {
    relay = await startRelay({ offerAuth: true });
    expect(await relayWarningAtStart(smtp(relay.port, { requireTls: false }))).toBe(
      "warning: the mail relay offers authentication but SMTP_USER and SMTP_PASSWORD are not set; /health reports unhealthy until they are",
    );
    await relay.close();
    relay = await startRelay();
    expect(await relayWarningAtStart(smtp(relay.port, { requireTls: false }))).toBeUndefined();
    expect(await relayWarningAtStart(smtp(Number(CLOSED_PORT), { requireTls: false }))).toBeUndefined();
  });
});

describe("[A20] the relay's result is reused for at most 30 seconds (DR-07)", () => {
  it("[A20] probes within 30 s make no new connection to the relay; a probe at 30 s checks again", async () => {
    relay = await startRelay();
    t = await appWithRelayAt(relay.port);
    const time = await t.load<Time>("./server/time/time.server.ts");
    const start = time.now();
    time.setClock(() => start);
    try {
      expect((await probe()).status).toBe(200);
      expect(relay.connections).toBe(1);
      time.setClock(() => time.plusSeconds(start, 29));
      expect((await probe()).status).toBe(200);
      expect(relay.connections).toBe(1);
      time.setClock(() => time.plusSeconds(start, 30));
      expect((await probe()).status).toBe(200);
      expect(relay.connections).toBe(2);
    } finally {
      time.setClock(undefined);
    }
  });

  it("[A20] a relay that has gone away is reported once the reused result is older than 30 s", async () => {
    relay = await startRelay();
    t = await appWithRelayAt(relay.port);
    const time = await t.load<Time>("./server/time/time.server.ts");
    const start = time.now();
    time.setClock(() => start);
    try {
      expect((await probe()).status).toBe(200);
      await relay.close();
      relay = undefined;
      time.setClock(() => time.plusSeconds(start, 30));
      expect((await probe()).status).toBe(503);
    } finally {
      time.setClock(undefined);
    }
  });

  it("[A20] probes that arrive together share one check of the relay", async () => {
    relay = await startRelay();
    t = await appWithRelayAt(relay.port);
    const answers = await Promise.all([probe(), probe(), probe()]);
    expect(answers.map((r) => r.status)).toEqual([200, 200, 200]);
    expect(relay.connections).toBe(1);
  });
});

describe("[A20] [A18] [QR-20] the health answer itself", () => {
  it("[A20] [A18] carries the security headers, is not stored, sets no cookie, and names no host, address, user or secret", async () => {
    relay = await startRelay();
    t = await appWithRelayAt(relay.port, { SMTP_USER: "", SMTP_PASSWORD: "" });
    const res = await probe();
    expect(res.headers["content-security-policy"]).toMatch(/frame-ancestors 'none'/);
    expect(res.headers["x-frame-options"]).toBe("DENY");
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(res.headers["set-cookie"]).toBeUndefined();
    for (const secret of ["localhost", "127.0.0.1", String(relay.port), "seminars-local-only", "postgres", process.env.SESSION_SECRET!]) {
      expect(res.text).not.toContain(secret);
    }
  });

  it("[A20] answers the same through HEAD and with a trailing query, and needs no sign-in", async () => {
    relay = await startRelay();
    t = await appWithRelayAt(relay.port);
    expect((await request(t.app).head("/health")).status).toBe(200);
    expect((await request(t.app).get("/health?x=1")).status).toBe(200);
  });
});

/**
 * A TCP proxy to PostgreSQL that can stop answering: once stalled it keeps every connection open and forwards nothing
 * in either direction, as a database (or the network to it) that hangs without closing anything.
 */
async function stallableProxyTo(target: { host: string; port: number }) {
  let stalled = false;
  const sockets = new Set<net.Socket>();
  const server = net.createServer((client) => {
    const upstream = net.connect(target.port, target.host);
    for (const s of [client, upstream]) {
      sockets.add(s);
      s.on("error", () => undefined);
    }
    client.on("data", (d) => void (stalled || upstream.write(d)));
    upstream.on("data", (d) => void (stalled || client.write(d)));
    client.on("close", () => upstream.destroy());
    upstream.on("close", () => client.destroy());
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    port: (server.address() as AddressInfo).port,
    stall: () => void (stalled = true),
    close: () => {
      for (const s of sockets) s.destroy();
      return new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}

describe("[A20] [QR-21] a database that stops answering on an open connection", () => {
  let proxy: Awaited<ReturnType<typeof stallableProxyTo>> | undefined;
  let own: TestDb | undefined;
  afterEach(async () => {
    await t?.close();
    t = undefined;
    await proxy?.close();
    proxy = undefined;
    await own?.drop();
    own = undefined;
  });

  it("[A20] [QR-21] answers 503 naming the database as failing within the check's limit, and keeps no stuck connection", async () => {
    own = await freshDb();
    const url = new URL(own.url);
    proxy = await stallableProxyTo({ host: url.hostname, port: Number(url.port) });
    url.hostname = "127.0.0.1";
    url.port = String(proxy.port);
    relay = await startRelay();
    t = await appWithRelayAt(relay.port, { DATABASE_URL: url.toString() });
    const { DATABASE_CHECK_LIMIT_MS } = await t.load<DbHealth>("./server/db/health.server.ts");
    expect(DATABASE_CHECK_LIMIT_MS).toBe(5_000);
    const pool = (await t.load<Pool>("./server/db/pool.server.ts")).db();

    // The first probe leaves an open, idle connection in the pool; then the database stops answering on it.
    expect((await probe()).status).toBe(200);
    expect(pool.idleCount).toBe(1);
    proxy.stall();

    const started = performance.now();
    const res = await probe();
    const took = performance.now() - started;
    expect(res.status).toBe(503);
    expect(res.text).toBe('{"status":"unhealthy","checks":{"database":"failing","mailRelay":"ok"}}');
    expect(took).toBeGreaterThanOrEqual(DATABASE_CHECK_LIMIT_MS - 50);
    expect(took).toBeLessThan(DATABASE_CHECK_LIMIT_MS + 1_000);
    // The stuck connection was destroyed, not kept out of the pool or handed back to it.
    expect(pool.totalCount).toBe(0);
  }, 15_000);

  it("[A20] [QR-21] answers 503 naming the database as failing within the check's limit when a connection never completes", async () => {
    // A listener that accepts connections and never answers: the connection is never ready, so only the limit ends it.
    const silent = new Set<net.Socket>();
    const listener = net.createServer((s) => {
      silent.add(s);
      s.on("error", () => undefined);
    });
    await new Promise<void>((resolve) => listener.listen(0, "127.0.0.1", resolve));
    try {
      relay = await startRelay();
      const port = (listener.address() as AddressInfo).port;
      t = await appWithRelayAt(relay.port, { DATABASE_URL: `postgres://seminars:seminars-local-only@127.0.0.1:${port}/seminars` });
      const { DATABASE_CHECK_LIMIT_MS } = await t.load<DbHealth>("./server/db/health.server.ts");

      const started = performance.now();
      const res = await probe();
      const took = performance.now() - started;
      expect(res.status).toBe(503);
      expect(res.text).toBe('{"status":"unhealthy","checks":{"database":"failing","mailRelay":"ok"}}');
      expect(took).toBeGreaterThanOrEqual(DATABASE_CHECK_LIMIT_MS - 50);
      expect(took).toBeLessThan(DATABASE_CHECK_LIMIT_MS + 1_000);
    } finally {
      for (const s of silent) s.destroy();
      await new Promise<void>((resolve) => listener.close(() => resolve()));
    }
  }, 15_000);
});
