// A request body is never read without a bound: a body declared larger than the limit, or sent without a declared
// length, is refused before the session or a page reads it. Legacy (PHP) drops a body over its post_max_size; the
// limit here is the same size, so no form a person can fill in reaches it.
import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startApp, type TestApp } from "../support/app";

let t: TestApp;
let server: http.Server;
let port = 0;

beforeAll(async () => {
  t = await startApp();
  await t.db.sql.query(`INSERT INTO settings (name, value) VALUES ('site_name', 'sem-1-fix Site'), ('contact_email', 'sem-1-fix@example.org')`);
  server = t.app.listen(0);
  await new Promise((r) => server.once("listening", r));
  port = (server.address() as AddressInfo).port;
}, 60_000);
afterAll(async () => {
  await new Promise((r) => server?.close(r));
  await t?.close();
});

/** Sends a POST with the given body, with its length declared or (chunked) not, and reads the status and text. */
function post(path: string, body: Buffer, declareLength: boolean): Promise<{ status: number; text: string; sessionCookie: boolean }> {
  return new Promise((resolve, reject) => {
    const headers: Record<string, string | number> = { "content-type": "application/x-www-form-urlencoded", origin: "http://localhost:3000", host: "localhost:3000" };
    if (declareLength) headers["content-length"] = body.length;
    const req = http.request({ host: "localhost", port, path, method: "POST", headers }, (res) => {
      let text = "";
      res.setEncoding("utf8");
      res.on("data", (d) => (text += d));
      res.on("end", () => {
        resolve({ status: res.statusCode ?? 0, text, sessionCookie: /sid=/.test(String(res.headers["set-cookie"] ?? "")) });
        req.destroy();
      });
    });
    req.on("error", (err: NodeJS.ErrnoException) => (err.code === "EPIPE" || err.code === "ECONNRESET" ? undefined : reject(err)));
    // A large body is started, not finished: the answer must come before the server has read it.
    if (declareLength && body.length > 65536) req.write(body.subarray(0, 65536));
    else if (declareLength) req.end(body);
    else {
      req.write(body.subarray(0, 1024));
      req.end(body.subarray(1024));
    }
  });
}

const big = Buffer.alloc(9 * 1024 * 1024, "a");

describe("request bodies have a bound", () => {
  it("refuses a body declared larger than the limit on /sign-in, with 413 and no session", async () => {
    const res = await post("/sign-in", Buffer.concat([Buffer.from("email="), big]), true);
    expect(res.status).toBe(413);
    expect(res.sessionCookie).toBe(false);
  }, 30_000);

  it("refuses a body sent without a declared length on /sign-in, with 411", async () => {
    const res = await post("/sign-in", Buffer.from("email=a&password=b"), false);
    expect(res.status).toBe(411);
  }, 30_000);

  it("refuses a body declared larger than the limit on /cancel, with 413 and no session", async () => {
    const res = await post("/cancel", Buffer.concat([Buffer.from("email="), big]), true);
    expect(res.status).toBe(413);
    expect(res.sessionCookie).toBe(false);
  }, 30_000);

  it("refuses a body sent without a declared length on /cancel, with 411", async () => {
    const res = await post("/cancel", Buffer.from("email=a&password=b"), false);
    expect(res.status).toBe(411);
  }, 30_000);

  it("refuses a body declared larger than the limit on /bookings, with 413 and no session", async () => {
    const res = await post("/bookings", Buffer.concat([Buffer.from("email="), big]), true);
    expect(res.status).toBe(413);
    expect(res.sessionCookie).toBe(false);
  }, 30_000);

  it("refuses a body sent without a declared length on /bookings, with 411", async () => {
    const res = await post("/bookings", Buffer.from("email=a&password=b"), false);
    expect(res.status).toBe(411);
  }, 30_000);

  it("still reads an ordinary form", async () => {
    const res = await post("/sign-in", Buffer.from("email=nobody%40example.org&password=x"), true);
    expect(res.status).toBe(200);
    expect(res.text).toContain("<form");
  }, 30_000);
});
