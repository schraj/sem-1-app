// A11: the cancel page finds a booking only by the hash of the whole value from the link; the data layer is replaced
// here so that what is looked up can be seen.
import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

const looked: Buffer[] = [];
const cancelled: Buffer[] = [];
vi.mock("../../server/db/signups.server", () => ({
  activeBookingByTokenHash: async (hash: Buffer) => {
    looked.push(hash);
    return { name: "sem-1-w6 N", title: "sem-1-w6 T", seminar_date: "2026-12-14", start_time: "10:00" };
  },
  cancelBookingByTokenHash: async (hash: Buffer) => {
    cancelled.push(hash);
    return { title: "sem-1-w6 T" };
  },
}));

const { openCancel, confirmCancel } = await import("../../server/cancel/cancel.server");
const sha256 = (s: string) => createHash("sha256").update(s, "utf8").digest();

beforeEach(() => {
  looked.length = 0;
  cancelled.length = 0;
});

describe("[A11] the token of a cancel link", () => {
  it("[A11] [S-03.03.01] is looked up by the SHA-256 of the whole value, and the page carries the value for its form", async () => {
    const value = "sem-1-w6-token 1abc";
    expect(await openCancel(value)).toEqual({ kind: "question", token: value, name: "sem-1-w6 N", title: "sem-1-w6 T", date: "Monday 14 December 2026", time: "10:00" });
    expect(looked).toEqual([sha256(value)]);
  });

  it("[A11] [A12] [S-03.03.02] a confirmation cancels by the SHA-256 of the whole value", async () => {
    expect(await confirmCancel("sem-1-w6-token")).toEqual({ kind: "cancelled", title: "sem-1-w6 T" });
    expect(cancelled).toEqual([sha256("sem-1-w6-token")]);
  });

  it("[A11] [S-03.03.03] an empty value finds nothing, opening and confirming alike, without a lookup", async () => {
    expect(await openCancel("")).toEqual({ kind: "notFound" });
    expect(await confirmCancel("")).toEqual({ kind: "notFound" });
    expect([...looked, ...cancelled]).toEqual([]);
  });
});
