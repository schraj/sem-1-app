// A16, QR-16: the application has no test-only routes (DR-14). Every address under /__test/, read or sent, answers as
// any unknown address does and writes nothing, whether or not the environment carries the old switch `TEST_ROUTES=on`.
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startApp, type TestApp } from "../support/app";

const ADDRESSES = ["/__test/accounts", "/__test/seminars", "/__test/bookings", "/__test/seminars/1/date", "/__test/"];

/** The answer with its per-response nonce taken out, so two answers can be compared whole. */
const shape = (res: request.Response) => ({
  status: res.status,
  type: res.headers["content-type"],
  csp: (res.headers["content-security-policy"] ?? "").replace(/'nonce-[^']+'/, "'nonce-*'"),
  frame: res.headers["x-frame-options"],
  sniff: res.headers["x-content-type-options"],
  body: res.text.replace(/nonce="[^"]+"/g, 'nonce="*"').replaceAll("/sem-1-g3-no-such-page", "<address>"),
});

for (const setting of ["on", undefined] as const) {
  describe(`[A16] [QR-16] test-only addresses with TEST_ROUTES ${setting ?? "absent"}`, () => {
    let t: TestApp;
    beforeAll(async () => {
      delete process.env.TEST_ROUTES;
      t = await startApp(setting ? { TEST_ROUTES: setting } : {});
    }, 60_000);
    afterAll(async () => {
      await t?.close();
      delete process.env.TEST_ROUTES;
    });

    it("[A16] [QR-16] every /__test/ address, read or sent, answers exactly as an unknown address", async () => {
      const unknownGet = shape(await request(t.app).get("/sem-1-g3-no-such-page"));
      expect(unknownGet.status).toBe(404);
      for (const address of ADDRESSES) {
        const got = shape(await request(t.app).get(address));
        expect({ ...got, body: got.body.replaceAll(address, "<address>") }, `GET ${address}`).toEqual(unknownGet);
      }
      const records = async () => (await t.db.sql.query(
        "SELECT (SELECT count(*) FROM accounts) AS accounts, (SELECT count(*) FROM seminars) AS seminars, (SELECT count(*) FROM signups) AS signups, (SELECT count(*) FROM settings) AS settings",
      )).rows[0];
      const before = await records();
      const origin = new URL(process.env.SITE_URL!).origin;
      const unknownPost = await request(t.app).post("/sem-1-g3-no-such-page").set("Origin", origin).type("json")
        .send({ name: "sem-1-g3-account" });
      for (const address of ADDRESSES) {
        const res = await request(t.app).post(address).set("Origin", origin).type("json").send({ name: "sem-1-g3-account" });
        expect(res.status, `POST ${address}`).toBe(unknownPost.status);
        expect(res.status, `POST ${address}`).toBeGreaterThanOrEqual(400);
      }
      // Sent, they write nothing: no account, seminar, booking or setting appears.
      expect(await records()).toEqual(before);
    });
  });
}
