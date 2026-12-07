// The README's administration SQL does what it says (A4's operation, design section 12): each line that clears a
// block, run as written with the blocked address and account in place of the examples, lets that account sign in again.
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

/** Blocks the account from this client address, runs the README's line that ends with `comment` (the block and the
 * account put in place of the examples), and signs in. */
async function clearedByReadme(comment: string): Promise<number> {
  const readme = readFileSync("README.md", "utf8");
  const line = readme.split("\n").find((l) => l.startsWith("DELETE FROM sign_in_limits ") && l.endsWith(`-- ${comment}`));
  expect(line, "README gives the SQL that clears a block").toBeDefined();
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  try {
    await signIn("wrong");
    await signIn("wrong");
    expect((await signIn("blocked-pass")).text).toContain(FAILED);
    const blocked = log.mock.calls.map((c) => String(c[0])).map((l) => /address blocked for one account \((.*)\)/.exec(l)?.[1]).find(Boolean);
    expect(blocked, "the log names the blocked address").toBeDefined();
    await t.db.sql.query(line!.replace("192.0.2.10", blocked!).replace("jo.bloggs@example.org", "sem-1-g4-blocked@example.org"));
    return (await signIn("blocked-pass")).status;
  } finally {
    log.mockRestore();
  }
}

describe("[A4] the README's SQL clears a blocked address", () => {
  it("[A4] the address named in the blocked-address log line, put into the README's line for one account, can sign in again", async () => {
    expect(await clearedByReadme("clears one account's block from an address")).toBe(302);
  });

  it("[A4] the address named in the blocked-address log line, put into the README's line for every account, can sign in again", async () => {
    expect(await clearedByReadme("clears every block from an address")).toBe(302);
  });
});
