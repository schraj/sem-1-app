// Booking a place (F-03.01) and its confirmation mail (F-03.02): legacy's rules in legacy's order (signup.php at
// cd6344d), applied under a lock on the seminar's row so that they hold at the moment of writing (A9, A10, DR-06).
import { accountById, type BookingAccount } from "../db/accounts.server";
import { withTransaction } from "../db/pool.server";
import { lockSeminarForBooking, seminarById, type SeminarRow } from "../db/seminars.server";
import { countActiveBookings, hasActiveBooking, insertBooking, isSecondActiveBooking } from "../db/signups.server";
import { newCancelToken } from "../cancel/token.server";
import { config } from "../config/config.server";
import { sendConfirmation } from "../mail/confirmation.server";
import type { Settings } from "../settings/settings.server";
import { phpTrim } from "../text.server";
import { bookingClosed, longDate, now, siteZone } from "../time/time.server";

export const DUPLICATE = "You already have a place on this seminar.";
export const FULL = "Sorry, this seminar is full.";

/**
 * A seminar is full once its active bookings have reached its capacity: the list then says "Full" and a booking is
 * refused (the owner's answer on #197; legacy refused only past the capacity, B-09, D-23).
 */
export const isFull = (activeBookings: number, capacity: number): boolean => activeBookings >= capacity;

/** The largest number a seminar's id column holds; a larger number names no seminar. */
const MAX_ID = 2_147_483_647;

/**
 * A seminar number as legacy reads one (`(int)` in signup.php:5, PHP 7.4): optional leading white space, then the
 * longest leading number PHP recognises, with a sign, a fraction and an exponent ("8abc" is 8, "8.9" is 8, "1e1" is 10,
 * "0.8e1" is 8), cut toward zero. Text without a leading number is 0; so is a number no seminar's id can hold.
 */
export function seminarNumber(text: string): number {
  const m = /^[ \t\n\r\v\f]*([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?)/.exec(text);
  if (!m) return 0;
  const n = Math.trunc(Number(m[1]));
  return Number.isFinite(n) && n > 0 && n <= MAX_ID ? n : 0;
}

/** QR-02: the most a dietary note keeps, in bytes of UTF-8. */
export const DIETARY_LIMIT_BYTES = 200;

/**
 * The dietary note as stored (A13): trimmed of the characters PHP's trim() removes, then cut without a message to
 * DIETARY_LIMIT_BYTES, back to the last whole character (legacy's substr() could keep half of one, B-14). A NUL
 * character inside the note is dropped: legacy stores it, but PostgreSQL text cannot hold one, and the booking must
 * still be made as legacy makes it. The note is shown nowhere, so nobody sees the difference.
 */
export function dietaryNote(typed: string): string {
  const bytes = Buffer.from(phpTrim(typed).replaceAll("\0", ""), "utf8");
  if (bytes.length <= DIETARY_LIMIT_BYTES) return bytes.toString("utf8");
  let end = DIETARY_LIMIT_BYTES;
  while (end > 0 && (bytes[end]! & 0xc0) === 0x80) end--;
  return bytes.subarray(0, end).toString("utf8");
}

/** What the booking page shows about a seminar, in every state. */
export interface SeminarDetails {
  number: number;
  title: string;
  /** "Monday 14 December 2026", in the site zone's calendar. */
  date: string;
  time: string;
  room: string;
  description: string;
}

function details(s: SeminarRow): SeminarDetails {
  return { number: s.id, title: s.title, date: longDate(s.seminar_date), time: s.start_time, room: s.room, description: s.description };
}


export type BookingPage =
  | { kind: "unknown" }
  | { kind: "closed"; seminar: SeminarDetails }
  | { kind: "open"; seminar: SeminarDetails; name: string; closeHour: number };

/** The booking page of a seminar for a signed-in account (S-03.01.02 to S-03.01.05). Opening it changes nothing. */
export async function openBookingPage(input: { number: string; accountId: number; settings: Settings }): Promise<BookingPage> {
  const seminar = await seminarById(seminarNumber(input.number));
  if (!seminar) return { kind: "unknown" };
  const closeHour = config().signupCloseHour;
  if (bookingClosed(seminar.seminar_date, siteZone(input.settings.timezone), closeHour)) {
    return { kind: "closed", seminar: details(seminar) };
  }
  // An account removed by SQL while signed in shows an empty name, as legacy's current_account() gives none.
  return { kind: "open", seminar: details(seminar), name: (await accountById(input.accountId))?.name ?? "", closeHour };
}

export type BookingResult =
  | { kind: "unknown" }
  | { kind: "closed"; seminar: SeminarDetails }
  | { kind: "refused"; seminar: SeminarDetails; name: string; closeHour: number; message: string }
  /** `mailSent` is false when the relay did not take the confirmation (A23; the owner on #197, D-21). */
  | { kind: "booked"; seminar: SeminarDetails; email: string; mailSent: boolean };

type Decision =
  | { kind: "unknown" }
  | { kind: "closed"; seminar: SeminarRow }
  | { kind: "refused"; seminar: SeminarRow; name: string; message: string }
  | { kind: "booked"; seminar: SeminarRow; account: BookingAccount; token: string };

/**
 * A booking submission by a signed-in account (S-03.01.05 to S-03.01.12). Under the seminar's lock, with "now" read
 * after it is granted: the seminar must exist, booking must not have closed, the account must have no active booking
 * on it, and the seminar must not be full (its active bookings below its capacity). Full with the waiting list switched
 * on, nothing is stored and the request fails (legacy's waiting-list branch writes to a table that does not exist). The
 * confirmation is sent after the booking is committed, and the result tells whether the relay took it; a booking
 * stands either way (A23).
 */
export async function book(input: { number: string; accountId: number; dietary: string; settings: Settings }): Promise<BookingResult> {
  const closeHour = config().signupCloseHour;
  const zone = siteZone(input.settings.timezone);
  // Read before the transaction, so that a booking never holds two of the pool's connections at once.
  const who = await accountById(input.accountId);
  let decision: Decision;
  let locked: SeminarRow | undefined;
  try {
    decision = await withTransaction(async (tx): Promise<Decision> => {
      const seminar = await lockSeminarForBooking(tx, seminarNumber(input.number));
      if (!seminar) return { kind: "unknown" };
      locked = seminar;
      if (bookingClosed(seminar.seminar_date, zone, closeHour)) return { kind: "closed", seminar };
      const dietary = dietaryNote(input.dietary);
      if (who && (await hasActiveBooking(tx, seminar.id, who.id))) return { kind: "refused", seminar, name: who.name, message: DUPLICATE };
      if (isFull(await countActiveBookings(tx, seminar.id), seminar.capacity)) {
        if (input.settings.waitlistEnabled === "1") throw new Error("booking on a full seminar with the waiting list switched on");
        return { kind: "refused", seminar, name: who?.name ?? "", message: FULL };
      }
      // An account removed by SQL while signed in cannot be booked for (legacy's insert fails on its empty account id).
      if (!who) throw new Error("the signed-in account no longer exists");
      const { token, hash } = newCancelToken();
      await insertBooking(tx, { seminarId: seminar.id, accountId: who.id, name: who.name, dietary, cancelTokenHash: hash, createdAt: now() });
      return { kind: "booked", seminar, account: who, token };
    });
  } catch (err) {
    // The database's own refusal of a second active booking (A9) reads as legacy's duplicate message.
    if (isSecondActiveBooking(err) && locked && who) decision = { kind: "refused", seminar: locked, name: who.name, message: DUPLICATE };
    else throw err;
  }

  switch (decision.kind) {
    case "unknown":
      return decision;
    case "closed":
      return { kind: "closed", seminar: details(decision.seminar) };
    case "refused":
      return { kind: "refused", seminar: details(decision.seminar), name: decision.name, closeHour, message: decision.message };
    case "booked": {
      const { seminar, account: booker, token } = decision;
      const mailSent = await sendConfirmation({
        to: booker.email,
        name: booker.name,
        seminar: { title: seminar.title, date: seminar.seminar_date, time: seminar.start_time, room: seminar.room },
        siteUrl: config().siteUrl,
        token,
        mailFrom: input.settings.mailFrom,
      });
      return { kind: "booked", seminar: details(seminar), email: booker.email, mailSent };
    }
  }
}
