// A2 and A4: every failure of an address that is not blocked takes exactly one password verification, whatever the
// reason, so the time taken reveals nothing; a blocked address takes none and touches no account.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const verify = vi.fn(async (hash: string, password: string) => hash === "hash-of-right" && password === "right");
const lockAccount = vi.fn();
const wrong = vi.fn();
const success = vi.fn();
const take = vi.fn(async () => true);
const giveBack = vi.fn(async () => undefined);

// The stand-in verification is counted as a verification against a hash of its own.
const standIn = async (password: string) => (await verify("$argon2id$stand-in", password)) && false;
vi.mock("../../server/auth/password.server", () => ({ verifyPassword: verify, verifyAgainstStandIn: standIn }));
vi.mock("../../server/db/accounts.server", () => ({ lockAccountForSignIn: lockAccount, recordWrongPassword: wrong, recordSignIn: success }));
vi.mock("../../server/db/pool.server", () => ({ withTransaction: (work: (tx: object) => Promise<unknown>) => work({}) }));
vi.mock("../../server/auth/addressLimit.server", () => ({ addressKey: (a: string) => a, takeAttempt: take, giveAttemptBack: giveBack }));
vi.mock("../../server/config/config.server", () => ({ config: () => ({ maxLoginAttempts: 5, lockoutMinutes: 15 }) }));

const { signIn } = await import("../../server/auth/signIn.server");
const { setClock } = await import("../../server/time/time.server");

const account = (over: object = {}) => ({ id: 7, name: "sem-1-w3 Member", password_hash: "hash-of-right", failed_logins: 0, last_failed: null, ...over });
const attempt = (password: string, email = "m@example.org") => signIn({ email, password, clientAddress: "203.0.113.7" });

beforeEach(() => {
  vi.clearAllMocks();
  setClock(() => new Date("2026-12-07T12:00:00Z"));
});
afterEach(() => setClock(undefined));

describe("[A2] [A4] password verifications per attempt", () => {
  it("[A2] an unknown address takes one verification and changes no account", async () => {
    lockAccount.mockResolvedValue(null);
    expect(await attempt("right")).toEqual({ ok: false, email: "m@example.org" });
    expect(verify).toHaveBeenCalledTimes(1);
    expect(verify.mock.calls[0]![0]).toMatch(/^\$argon2id\$/);
    expect(wrong).not.toHaveBeenCalled();
    expect(giveBack).not.toHaveBeenCalled();
  });

  it("[A2] [A3] a locked account takes one verification, against no hash of its own, and is not counted", async () => {
    lockAccount.mockResolvedValue(account({ failed_logins: 5, last_failed: new Date("2026-12-07T11:50:00Z") }));
    expect((await attempt("right")).ok).toBe(false);
    expect(verify).toHaveBeenCalledTimes(1);
    expect(verify.mock.calls[0]![0]).not.toBe("hash-of-right");
    expect(wrong).not.toHaveBeenCalled();
    expect(success).not.toHaveBeenCalled();
  });

  it("[A3] an account whose lock has run out (15 minutes after the last wrong password) is checked again", async () => {
    lockAccount.mockResolvedValue(account({ failed_logins: 5, last_failed: new Date("2026-12-07T11:45:00Z") }));
    expect((await attempt("right")).ok).toBe(true);
    lockAccount.mockResolvedValue(account({ failed_logins: 5, last_failed: new Date("2026-12-07T11:45:00.001Z") }));
    expect((await attempt("right")).ok).toBe(false);
  });

  it("[A2] [A3] a wrong password takes one verification and is counted; the right one clears the count and gives the unit back", async () => {
    lockAccount.mockResolvedValue(account({ failed_logins: 4 }));
    expect((await attempt("wrong")).ok).toBe(false);
    expect(verify).toHaveBeenCalledTimes(1);
    expect(wrong).toHaveBeenCalledWith({}, 7, new Date("2026-12-07T12:00:00Z"));
    expect(giveBack).not.toHaveBeenCalled();
    expect(await attempt("right")).toEqual({ ok: true, accountId: 7, name: "sem-1-w3 Member" });
    expect(verify).toHaveBeenCalledTimes(2);
    expect(success).toHaveBeenCalledWith({}, 7, new Date("2026-12-07T12:00:00Z"));
    expect(giveBack).toHaveBeenCalledTimes(1);
  });

  it("[A2] empty fields take one verification like any other failure", async () => {
    lockAccount.mockResolvedValue(null);
    expect(await signIn({ email: "", password: "", clientAddress: "203.0.113.7" })).toEqual({ ok: false, email: "" });
    expect(verify).toHaveBeenCalledTimes(1);
  });

  it("[A4] a blocked address takes no verification and reads no account, even with the right password", async () => {
    take.mockResolvedValueOnce(false);
    lockAccount.mockResolvedValue(account());
    expect(await attempt("right", " M@Example.org ")).toEqual({ ok: false, email: "m@example.org" });
    expect(verify).not.toHaveBeenCalled();
    expect(lockAccount).not.toHaveBeenCalled();
    expect(wrong).not.toHaveBeenCalled();
    expect(success).not.toHaveBeenCalled();
  });

  it("[A4] takes the unit before the password is checked", async () => {
    lockAccount.mockResolvedValue(account());
    await attempt("right");
    expect(take.mock.invocationCallOrder[0]!).toBeLessThan(verify.mock.invocationCallOrder[0]!);
  });
});
