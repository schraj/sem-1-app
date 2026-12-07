// The pure rules of booking: how a seminar number is read (S-03.01.02), what is kept of the dietary note (A13, QR-02)
// and when a seminar is full (A10).
import { describe, expect, it } from "vitest";
import { DIETARY_LIMIT_BYTES, dietaryNote, isFull, seminarNumber } from "../../server/booking/booking.server";

describe("[A25] [S-03.01.02] the seminar number", () => {
  it("is read as PHP's (int) reads it: its leading number, cut toward zero", () => {
    const cases: Array<[string, number]> = [
      ["7", 7], ["8abc", 8], ["007", 7], [" 8", 8], ["\t\n8", 8], ["+8", 8], ["8.9", 8], ["8 9", 8],
      ["", 0], ["abc", 0], ["0", 0], ["a8", 0], ["-3", 0], [".8", 0], ["+", 0],
      ["1e1", 10], ["1E1", 10], ["0.8e1", 8], [".8e1", 8], ["8e0abc", 8], ["8e", 8], ["8e+", 8], ["80e-1", 8],
      ["8.", 8], ["1e-1", 0], ["-1e1", 0], ["1e10", 0], ["1e400", 0],
    ];
    for (const [text, n] of cases) expect(seminarNumber(text), JSON.stringify(text)).toBe(n);
  });

  it("treats a number too large for a seminar's id as naming no seminar", () => {
    expect(seminarNumber("2147483647")).toBe(2147483647);
    expect(seminarNumber("2147483648")).toBe(0);
    expect(seminarNumber("99999999999999999999999")).toBe(0);
  });
});

describe("[A13] [QR-02] the dietary note", () => {
  it("[A13] [S-03.01.07] is trimmed of space, tab, line feed, carriage return, NUL and vertical tab at both ends, nothing else", () => {
    expect(dietaryNote(" \t\n\r\0\u000bno nuts \t\n\r\0\u000b")).toBe("no nuts");
    expect(dietaryNote("a\n b")).toBe("a\n b");
    expect(dietaryNote(" x ")).toBe(" x "); // a non-breaking space is kept, as PHP's trim() keeps it
    expect(dietaryNote("\f x")).toBe("\f x");
    expect(dietaryNote("")).toBe("");
    expect(dietaryNote("   ")).toBe("");
  });

  it("[A13] [S-03.01.07] keeps a note with NUL characters inside it, without them (PostgreSQL text cannot hold one)", () => {
    expect(dietaryNote("a\0b")).toBe("ab");
    expect(dietaryNote(" \0no\0 nuts\0 ")).toBe("no nuts");
    expect(dietaryNote(`${"x".repeat(199)}\0yz`)).toBe(`${"x".repeat(199)}y`);
  });

  it("[A13] [QR-02] keeps a note of at most 200 bytes whole", () => {
    expect(DIETARY_LIMIT_BYTES).toBe(200);
    expect(dietaryNote("x".repeat(200))).toBe("x".repeat(200));
    expect(dietaryNote("é".repeat(100))).toBe("é".repeat(100));
  });

  it("[A13] [QR-02] cuts a longer note to its first 200 bytes, after the trim, so it can end in a space", () => {
    expect(dietaryNote(`  ${"x".repeat(199)} yz  `)).toBe(`${"x".repeat(199)} `);
    expect(dietaryNote("no shellfish ".repeat(25))).toBe("no shellfish ".repeat(25).slice(0, 200));
  });

  it("[A13] [QR-02] cuts back to the last whole character when byte 200 falls inside one (B-14 fixed)", () => {
    expect(dietaryNote(`a${"é".repeat(100)}`)).toBe(`a${"é".repeat(99)}`); // 201 bytes; the 100th é spans bytes 200-201
    expect(dietaryNote(`${"x".repeat(199)}€`)).toBe("x".repeat(199)); // € is three bytes
    expect(dietaryNote(`${"x".repeat(198)}😀`)).toBe("x".repeat(198)); // four bytes
    expect(dietaryNote(`${"x".repeat(196)}😀z`)).toBe(`${"x".repeat(196)}😀`); // exactly 200 bytes kept
    for (const s of [`a${"é".repeat(150)}`, "€".repeat(80), `${"😀".repeat(60)}`]) {
      const kept = dietaryNote(s);
      expect(Buffer.byteLength(kept, "utf8")).toBeLessThanOrEqual(200);
      expect(Buffer.byteLength(kept, "utf8")).toBeGreaterThan(196);
      expect(kept).not.toContain("�");
      expect(s.startsWith(kept)).toBe(true);
    }
  });
});

describe("[A10] [S-03.01.09] when a seminar is full", () => {
  it("[A10] is not full at capacity - 1 active bookings, and full at the capacity and past it", () => {
    expect(isFull(3, 4)).toBe(false);
    expect(isFull(4, 4)).toBe(true);
    expect(isFull(5, 4)).toBe(true);
    expect(isFull(0, 0)).toBe(true);
  });
});
