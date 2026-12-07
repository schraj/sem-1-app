// The README's administration SQL does what it says (A4's operation, design section 12): the line that clears a
// blocked address, run as written with the blocked address in place of the example, lets that address sign in again.
import { readFileSync } from "node:fs";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { startApp, type TestApp } from "../support/app";
import { addAccount, attempt, FAILED } from "../support/signIn";

let t: TestApp;
beforeAll(async () => {
  t = await startApp({ SIGNIN_ADDRESS_LIMIT: "2", MAX_LOGIN_ATTEMPTS: "1000" });
  await addAccount(t.db, "sem-1-g4-blocked@example.org", "blocked-pass", "sem-1-g4 Blocked");
}, 60_000);
afterAll(async () => { await t?.close(); });

const signIn = (password: string) => attempt(request(t.app), { email: "sem-1-g4-blocked@example.org", password, next: "/" });

describe("[A4] the README's SQL clears a blocked address", () => {
  it("[A4] the address named in the blocked-address log line, put into the README's line, can sign in again", async () => {
    const readme = readFileSync("README.md", "utf8");
    const line = /^DELETE FROM sign_in_limits .*192\.0\.2\.10.*;/m.exec(readme)?.[0];
    expect(line, "README gives the SQL that clears an address").toBeDefined();

    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    try {
      await signIn("wrong");
      await signIn("wrong");
      expect((await signIn("blocked-pass")).text).toContain(FAILED);
      const blocked = log.mock.calls.map((c) => String(c[0])).map((l) => /address blocked \((.*)\)/.exec(l)?.[1]).find(Boolean);
      expect(blocked, "the log names the blocked address").toBeDefined();

      await t.db.sql.query(line!.replace("192.0.2.10", blocked!));
      expect((await signIn("blocked-pass")).status).toBe(302);
    } finally {
      log.mockRestore();
    }
  });
});
