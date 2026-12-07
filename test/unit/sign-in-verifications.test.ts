// A2, A3 and A4: every failure of an address that is not blocked takes exactly one password verification, whatever the
// reason, so the time taken reveals nothing; a blocked address takes none and touches no account; the outcome is
// decided from the account as re-read under its lock after the verification, which runs outside any transaction.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const verify = vi.fn(async (hash: string, password: string) => {
  openAtVerify.push(open);
  return hash === "hash-of-right" && password === "right";
});
const read = vi.fn();
const lockAccount = vi.fn();
const wrong = vi.fn();
const success = vi.fn();
const take = vi.fn(async () => true);
const giveBack = vi.fn(async () => undefined);

// The stand-in verification is counted as a verification against a hash of its own.
const standIn = async (password: string) => (await verify("$argon2id$stand-in", password)) && false;
vi.mock("../../server/auth/password.server", () => ({ verifyPassword: verify, verifyAgainstStandIn: standIn }));
vi.mock("../../server/db/accounts.server", () => ({ accountForSignIn: read, lockAccount, recordWrongPassword: wrong, recordSignIn: success }));
/** How many transactions are open; a verification records it, and must find none. */
let open = 0;
const openAtVerify: number[] = [];
vi.mock("../../server/db/pool.server", () => ({
  withTransaction: async (work: (tx: object) => Promise<unknown>) => {
    open++;
    try {
      return await work({});
    } finally {
      open--;
    }
  },
}));
vi.mock("../../server/auth/addressLimit.server", () => ({ takeAttempt: take, giveAttemptBack: giveBack }));
vi.mock("../../server/config/config.server", () => ({ config: () => ({ maxLoginAttempts: 5, lockoutMinutes: 15 }) }));

const { signIn } = await import("../../server/auth/signIn.server");
const { setClock } = await import("../../server/time/time.server");

const account = (over: object = {}) => ({ id: 7, name: "sem-1-w3 Member", password_hash: "hash-of-right", failed_logins: 0, last_failed: null, ...over });
const attempt = (password: string, email = "m@example.org") => signIn({ email, password, clientAddress: "203.0.113.7" });

/** The account as read before verification and as re-read under the lock (the same unless a test says otherwise). */
const stored = (value: object | null) => {
  read.mockResolvedValue(value);
  lockAccount.mockImplementation(async (_tx: object, id: number | null) => (id === null ? null : value));
};

beforeEach(() => {
  vi.clearAllMocks();
  openAtVerify.length = 0;
  setClock(() => new Date("2026-12-07T12:00:00Z"));
});
afterEach(() => setClock(undefined));

describe("[A2] [A4] password verifications per attempt", () => {
  it("[A2] an unknown address takes one verification and changes no account", async () => {
    stored(null);
    expect(await attempt("right")).toEqual({ ok: false, email: "m@example.org" });
    expect(verify).toHaveBeenCalledTimes(1);
    expect(verify.mock.calls[0]![0]).toMatch(/^\$argon2id\$/);
    expect(wrong).not.toHaveBeenCalled();
    expect(giveBack).not.toHaveBeenCalled();
  });

  it("[A2] [A3] a locked account takes one verification, against no hash of its own, and is not counted", async () => {
    stored(account({ failed_logins: 5, last_failed: new Date("2026-12-07T11:50:00Z") }));
    expect((await attempt("right")).ok).toBe(false);
    expect(verify).toHaveBeenCalledTimes(1);
    expect(verify.mock.calls[0]![0]).not.toBe("hash-of-right");
    expect(wrong).not.toHaveBeenCalled();
    expect(success).not.toHaveBeenCalled();
  });

  it("[A3] an account whose lock has run out (15 minutes after the last wrong password) is checked again", async () => {
    stored(account({ failed_logins: 5, last_failed: new Date("2026-12-07T11:45:00Z") }));
    expect((await attempt("right")).ok).toBe(true);
    stored(account({ failed_logins: 5, last_failed: new Date("2026-12-07T11:45:00.001Z") }));
    expect((await attempt("right")).ok).toBe(false);
  });

  it("[A2] [A3] a wrong password takes one verification and is counted; the right one clears the count and gives the unit back", async () => {
    stored(account({ failed_logins: 4 }));
    expect((await attempt("wrong")).ok).toBe(false);
    expect(verify).toHaveBeenCalledTimes(1);
    expect(wrong).toHaveBeenCalledWith({}, 7, 5, new Date("2026-12-07T12:00:00Z"));
    expect(giveBack).not.toHaveBeenCalled();
    expect(await attempt("right")).toEqual({ ok: true, accountId: 7, name: "sem-1-w3 Member" });
    expect(verify).toHaveBeenCalledTimes(2);
    expect(success).toHaveBeenCalledWith({}, 7, new Date("2026-12-07T12:00:00Z"));
    expect(giveBack).toHaveBeenCalledTimes(1);
  });

  it("[A2] empty fields take one verification like any other failure", async () => {
    stored(null);
    expect(await signIn({ email: "", password: "", clientAddress: "203.0.113.7" })).toEqual({ ok: false, email: "" });
    expect(verify).toHaveBeenCalledTimes(1);
  });

  it("[A4] a blocked address takes no verification and reads no account, even with the right password", async () => {
    take.mockResolvedValueOnce(false);
    stored(account());
    expect(await attempt("right", " M@Example.org ")).toEqual({ ok: false, email: "m@example.org" });
    expect(verify).not.toHaveBeenCalled();
    expect(read).not.toHaveBeenCalled();
    expect(lockAccount).not.toHaveBeenCalled();
    expect(wrong).not.toHaveBeenCalled();
    expect(success).not.toHaveBeenCalled();
  });

  it("[A4] takes the unit before the password is checked", async () => {
    stored(account());
    await attempt("right");
    expect(take.mock.invocationCallOrder[0]!).toBeLessThan(verify.mock.invocationCallOrder[0]!);
  });
});

describe("[A3] the outcome is decided from the account as it is after the verification", () => {
  it("[A3] verifies with no transaction open, for every kind of attempt", async () => {
    stored(account());
    await attempt("right");
    await attempt("wrong");
    stored(account({ failed_logins: 5, last_failed: new Date("2026-12-07T11:50:00Z") }));
    await attempt("right");
    stored(null);
    await attempt("right");
    expect(openAtVerify).toEqual([0, 0, 0, 0]);
  });

  it("[A2] [A3] makes the same locking read for every attempt that reaches the transaction, unknown and locked accounts included", async () => {
    stored(null);
    await attempt("right");
    stored(account({ failed_logins: 5, last_failed: new Date("2026-12-07T11:50:00Z") }));
    await attempt("right");
    stored(account());
    await attempt("wrong");
    expect(lockAccount.mock.calls.map((c) => c[1])).toEqual([null, 7, 7]);
    // The read itself queries for a null id too (matching no row), so the round trips are the same.
    const actual = await vi.importActual<typeof import("../../server/db/accounts.server")>("../../server/db/accounts.server");
    const query = vi.fn(async () => ({ rows: [] }));
    expect(await actual.lockAccount({ query } as never, null)).toBeNull();
    expect(query).toHaveBeenCalledTimes(1);
    expect(query.mock.calls[0]).toEqual([expect.stringContaining("FOR UPDATE"), [null]]);
  });

  it("[A3] a lock that began while the password was verified refuses the right password, and counts nothing", async () => {
    read.mockResolvedValue(account({ failed_logins: 4, last_failed: new Date("2026-12-07T11:59:00Z") }));
    lockAccount.mockResolvedValue(account({ failed_logins: 5, last_failed: new Date("2026-12-07T11:59:30Z") }));
    expect((await attempt("right")).ok).toBe(false);
    expect((await attempt("wrong")).ok).toBe(false);
    expect(success).not.toHaveBeenCalled();
    expect(wrong).not.toHaveBeenCalled();
    expect(giveBack).not.toHaveBeenCalled();
  });

  it("[A3] a wrong password counts from the count as re-read under the lock, not as first read", async () => {
    read.mockResolvedValue(account({ failed_logins: 1 }));
    lockAccount.mockResolvedValue(account({ failed_logins: 3, last_failed: new Date("2026-12-07T11:59:00Z") }));
    await attempt("wrong");
    expect(wrong).toHaveBeenCalledWith({}, 7, 4, new Date("2026-12-07T12:00:00Z"));
  });

  it("[A3] a password changed while the old one was verified refuses the attempt and counts nothing", async () => {
    read.mockResolvedValue(account());
    lockAccount.mockResolvedValue(account({ password_hash: "hash-set-meanwhile" }));
    expect((await attempt("right")).ok).toBe(false);
    expect((await attempt("wrong")).ok).toBe(false);
    expect(success).not.toHaveBeenCalled();
    expect(wrong).not.toHaveBeenCalled();
  });

  it("[A3] an account removed while the password was verified refuses the attempt", async () => {
    read.mockResolvedValue(account());
    lockAccount.mockResolvedValue(null);
    expect((await attempt("right")).ok).toBe(false);
    expect(success).not.toHaveBeenCalled();
  });
});

describe("[A3] the count starts again from zero when a lock ends (D-22)", () => {
  it("[A3] after the lock's 15 minutes, a wrong password brings the count to one, not past the maximum", async () => {
    stored(account({ failed_logins: 5, last_failed: new Date("2026-12-07T11:45:00Z") }));
    expect((await attempt("wrong")).ok).toBe(false);
    expect(wrong).toHaveBeenCalledWith({}, 7, 1, new Date("2026-12-07T12:00:00Z"));
  });

  it("[A3] a count at the maximum with no time recorded is a lock that has ended", async () => {
    stored(account({ failed_logins: 7, last_failed: null }));
    await attempt("wrong");
    expect(wrong).toHaveBeenCalledWith({}, 7, 1, new Date("2026-12-07T12:00:00Z"));
  });

  it("[A3] a count below the maximum keeps counting, however old its last wrong password", async () => {
    stored(account({ failed_logins: 4, last_failed: new Date("2026-01-01T00:00:00Z") }));
    await attempt("wrong");
    expect(wrong).toHaveBeenCalledWith({}, 7, 5, new Date("2026-12-07T12:00:00Z"));
  });
});
