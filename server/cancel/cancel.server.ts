// Cancelling a booking from the link in its confirmation mail (F-03.03, cancel.php at cd6344d): anyone who holds the
// link may see the booking and cancel it, without signing in. The link carries a token, matched by the hash of the
// whole value (A11, DR-01); the booking is marked cancelled, never deleted (A12).
import { activeBookingByTokenHash, cancelBookingByTokenHash } from "../db/signups.server";
import { longDate, now } from "../time/time.server";
import { hashToken } from "./token.server";

export type CancelPage =
  | { kind: "notFound" }
  | { kind: "question"; token: string; name: string; title: string; date: string; time: string }
  | { kind: "cancelled"; title: string };

/**
 * The cancel page for the token read from the link (S-03.03.01, S-03.03.03). A token that matches no active booking
 * whose seminar exists (a booking number, a guess, nothing) finds nothing. Opening the page changes nothing.
 */
export async function openCancel(token: string): Promise<CancelPage> {
  if (token === "") return { kind: "notFound" };
  const booking = await activeBookingByTokenHash(hashToken(token));
  if (!booking) return { kind: "notFound" };
  return { kind: "question", token, name: booking.name, title: booking.title, date: longDate(booking.seminar_date), time: booking.start_time };
}

/**
 * Cancels the active booking whose token was submitted (S-03.03.02): it is marked cancelled now and its place is free
 * at once; nobody is mailed. A booking can be cancelled whatever its seminar's date (S-03.03.04). A token that matches
 * no active booking, one already cancelled included, finds nothing and changes nothing (S-03.03.03).
 */
export async function confirmCancel(token: string): Promise<CancelPage> {
  if (token === "") return { kind: "notFound" };
  const cancelled = await cancelBookingByTokenHash(hashToken(token), now());
  return cancelled ? { kind: "cancelled", title: cancelled.title } : { kind: "notFound" };
}
