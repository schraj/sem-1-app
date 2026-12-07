// A19: what the application schedules to delete ended rows. The timers the running application sets are watched (the
// real timers still run), and the callback scheduled at the stated interval is run once to show that it deletes
// what has ended and keeps what has not.
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { startApp, type TestApp } from "../support/app";

type Scheduled = { callback: () => void; delay: number | undefined };
const intervals: Scheduled[] = [];
const timeouts: Scheduled[] = [];
let t: TestApp;

beforeAll(async () => {
  const realInterval = globalThis.setInterval;
  const realTimeout = globalThis.setTimeout;
  vi.spyOn(globalThis, "setInterval").mockImplementation(((callback: () => void, delay?: number, ...rest: unknown[]) => {
    intervals.push({ callback, delay });
    return realInterval(callback, delay, ...rest);
  }) as typeof setInterval);
  vi.spyOn(globalThis, "setTimeout").mockImplementation(((callback: () => void, delay?: number, ...rest: unknown[]) => {
    timeouts.push({ callback, delay });
    return realTimeout(callback, delay, ...rest);
  }) as typeof setTimeout);
  t = await startApp();
}, 60_000);
afterAll(async () => {
  vi.restoreAllMocks();
  await t?.close();
});

const until = async (check: () => Promise<boolean>) => {
  for (let i = 0; i < 50 && !(await check()); i++) await new Promise((r) => setTimeout(r, 100));
  return check();
};

describe("[A19] the application deletes ended rows at least every minute", () => {
  it("[A19] deletes the failed-sign-in counts whose window has ended, every minute from the start", async () => {
    const scheduled = intervals.filter((s) => s.delay !== undefined && s.delay > 0 && s.delay <= 60_000);
    expect(scheduled.length).toBeGreaterThan(0);
    await t.db.sql.query("INSERT INTO sign_in_limits (key, points, expire) VALUES ('sem-1-g1-ended', 2, $1), ('sem-1-g1-live', 2, $2)", [Date.now() - 1000, Date.now() + 600_000]);
    for (const s of scheduled) s.callback();
    const keys = async () => (await t.db.sql.query("SELECT key FROM sign_in_limits ORDER BY key")).rows.map((r) => r.key as string);
    expect(await until(async () => !(await keys()).includes("sem-1-g1-ended"))).toBe(true);
    expect(await keys()).toContain("sem-1-g1-live");
  });

  it("[A19] deletes ended sessions every minute once sessions are in use", async () => {
    await request(t.app).get("/"); // the first session: the store starts its prune
    const scheduled = () => timeouts.filter((s) => /pruneSessions/.test(String(s.callback)));
    expect(await until(async () => scheduled().length > 0)).toBe(true);
    // Every prune is scheduled a minute after the last, never later (the store would otherwise pick 50-150% at random).
    expect(scheduled().map((s) => s.delay)).toEqual(scheduled().map(() => 60_000));
    await t.db.sql.query("INSERT INTO session (sid, sess, expire) VALUES ('sem-1-g1-ended', '{}', now() - interval '1 second'), ('sem-1-g1-live', '{}', now() + interval '10 minutes')");
    scheduled().at(-1)!.callback();
    const sids = async () => (await t.db.sql.query("SELECT sid FROM session WHERE sid LIKE 'sem-1-g1-%' ORDER BY sid")).rows.map((r) => r.sid as string);
    expect(await until(async () => !(await sids()).includes("sem-1-g1-ended"))).toBe(true);
    expect(await sids()).toEqual(["sem-1-g1-live"]);
  });
});
