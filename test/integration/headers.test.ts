// A18: every response carries the security headers, whichever layer answers it. This file covers the Express layer in
// front of React Router (redirects, static files, missing assets, an error); the pages themselves are covered by the
// new-only end-to-end header check.
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import express from "express";
import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { renderFailurePage } from "../../app/failurePage";
import { errorHandler } from "../../server/http/errors.server";
import { securityHeaders } from "../../server/http/headers.server";

process.env.DATABASE_URL ??= process.env.DB_SERVER_URL ?? "postgres://seminars:seminars-local-only@localhost:55432/seminars";
process.env.SESSION_SECRET ??= "test-only-session-secret-0123456789abcdef";
process.env.SITE_URL ??= "http://localhost:3000";
process.env.SMTP_HOST ??= "localhost";

function expectSecurityHeaders(res: request.Response) {
  const csp = res.headers["content-security-policy"] ?? "";
  expect(csp).toMatch(/default-src 'self'/);
  expect(csp).toMatch(/script-src 'self' 'nonce-[A-Za-z0-9+/=]{24}'/);
  expect(csp).toMatch(/frame-ancestors 'none'/);
  expect(csp).toMatch(/object-src 'none'/);
  expect(res.headers["x-frame-options"]).toBe("DENY");
  expect(res.headers["x-content-type-options"]).toBe("nosniff");
  expect(res.headers["x-powered-by"]).toBeUndefined();
}

describe("[A18] [QR-20] security headers on responses the Express layer gives", () => {
  let app: express.Express;
  beforeAll(async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "seminars-static-"));
    mkdirSync(path.join(dir, "assets"));
    writeFileSync(path.join(dir, "assets", "app.js"), "console.log(1)");
    writeFileSync(path.join(dir, "favicon.ico"), "icon");
    const { createApp } = await import("../../server/app");
    app = createApp({ staticDir: dir });
  });

  it("[A18] carries them on the slash redirect", async () => {
    const res = await request(app).get("//cancel?token=x");
    expect(res.status).toBe(308);
    expectSecurityHeaders(res);
  });

  it("[A18] carries them on a static file and on a missing asset, which never reaches the pages", async () => {
    const ok = await request(app).get("/assets/app.js");
    expect(ok.status).toBe(200);
    expectSecurityHeaders(ok);
    const missing = await request(app).get("/assets/nothing.js");
    expect(missing.status).toBe(404);
    expect(missing.headers["set-cookie"]).toBeUndefined();
    expectSecurityHeaders(missing);
  });

  it("[A18] draws a new script nonce for every response", async () => {
    const a = await request(app).get("/favicon.ico");
    const b = await request(app).get("/favicon.ico");
    const nonce = (r: request.Response) => /'nonce-([^']+)'/.exec(r.headers["content-security-policy"] ?? "")?.[1];
    expect(nonce(a)).toBeTruthy();
    expect(nonce(a)).not.toBe(nonce(b));
  });

  it("[A18] carries them on an error raised before the pages", async () => {
    // The same two handlers createApp puts first and last, around a middleware that fails.
    const bare = express();
    bare.disable("x-powered-by");
    bare.use(securityHeaders());
    bare.use(() => {
      throw new Error("the session store is unreachable");
    });
    bare.use(errorHandler(renderFailurePage));
    const res = await request(bare).get("/");
    expect(res.status).toBe(500);
    expect(res.text).toMatch(/^<!DOCTYPE html>.*<p>Sorry, the request could not be completed\.<\/p>.*<\/html>$/s);
    expectSecurityHeaders(res);
  });

  it("[A18] tells browsers to keep to https when the site address is https, and not otherwise", async () => {
    const app = (https: boolean) => {
      const bare = express();
      bare.use(securityHeaders({ https }));
      bare.get("/", (_req, res) => res.send("ok"));
      return bare;
    };
    expect((await request(app(true)).get("/")).headers["strict-transport-security"]).toBe("max-age=31536000");
    expect((await request(app(false)).get("/")).headers["strict-transport-security"]).toBeUndefined();
  });
});
