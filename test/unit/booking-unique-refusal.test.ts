// A9: when the database itself refuses a second active booking (the partial unique index), the member gets legacy's
// duplicate message and no mail. The rule's own check runs first under the lock, so this path is reached only when
// that check misses; the data layer is replaced here to reach it.
import { beforeEach, describe, expect, it, vi } from "vitest";

const sent = vi.fn();
vi.mock("../../server/config/config.server", () => ({ config: () => ({ signupCloseHour: 17, siteUrl: "http://localhost:3000/" }) }));
vi.mock("../../server/db/pool.server", () => ({ withTransaction: (work: (tx: unknown) => Promise<unknown>) => work({}) }));
vi.mock("../../server/db/seminars.server", () => ({
  lockSeminarForBooking: async () => ({ id: 7, title: "sem-1-w5 T", description: "", seminar_date: "2099-01-01", start_time: "10:00", room: "R", capacity: 30 }),
}));
vi.mock("../../server/db/accounts.server", () => ({ accountById: async () => ({ id: 3, name: "sem-1-w5 N", email: "sem-1-w5@example.org" }) }));
vi.mock("../../server/db/signups.server", async (original) => ({
  ...(await original<typeof import("../../server/db/signups.server")>()),
  hasActiveBooking: async () => false,
  countActiveBookings: async () => 0,
  insertBooking: async () => {
    throw Object.assign(new Error('duplicate key value violates unique constraint "signups_one_active_idx"'), { code: "23505", constraint: "signups_one_active_idx" });
  },
}));
vi.mock("../../server/mail/confirmation.server", () => ({ sendConfirmation: sent }));

const { book, DUPLICATE } = await import("../../server/booking/booking.server");
const settings = { siteName: "", contactEmail: "", mailFrom: "", timezone: "Europe/London", waitlistEnabled: "0" };

beforeEach(() => sent.mockClear());

describe("[A9] the database's refusal of a second active booking", () => {
  it("[A9] [S-03.01.08] reads as the duplicate message, with the form again, and sends no mail", async () => {
    const result = await book({ number: "7", accountId: 3, dietary: "", settings });
    expect(result).toMatchObject({ kind: "refused", message: DUPLICATE, name: "sem-1-w5 N" });
    expect(sent).not.toHaveBeenCalled();
  });

  it("[A9] any other database failure is not taken for a duplicate", async () => {
    const signups = await import("../../server/db/signups.server");
    expect(signups.isSecondActiveBooking({ code: "23505", constraint: "signups_cancel_token_hash_key" })).toBe(false);
    expect(signups.isSecondActiveBooking({ code: "23503", constraint: "signups_one_active_idx" })).toBe(false);
    expect(signups.isSecondActiveBooking(new Error("x"))).toBe(false);
    expect(signups.isSecondActiveBooking(null)).toBe(false);
  });
});
