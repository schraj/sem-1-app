// The one place that reads the clock and does date arithmetic (A34, DR-09). Every date rule takes "now" from the
// application clock below and computes in the site time zone (A26). Seminar dates travel as `YYYY-MM-DD` text.
import { DateTime, IANAZone } from "luxon";

/** The zone legacy uses when the `timezone` setting is missing (includes/common.php:26 at cd6344d). */
export const DEFAULT_ZONE = "Europe/London";

let clock: () => Date = () => new Date();

/** The application clock: the moment every rule treats as now. */
export function now(): Date {
  return clock();
}

/** Replaces the application clock (tests only); `undefined` restores the system clock. */
export function setClock(replacement: (() => Date) | undefined): void {
  clock = replacement ?? (() => new Date());
}

/**
 * The site zone for a `timezone` setting: the default when the row is missing (`null`), the named zone when it names
 * one, and UTC otherwise (legacy's server default when PHP refuses the name, an empty value included).
 */
export function siteZone(setting: string | null): string {
  if (setting === null) return DEFAULT_ZONE;
  return isZoneName(setting) ? setting : "UTC";
}

/** Whether this text names a time zone the server knows. */
export function isZoneName(name: string): boolean {
  return IANAZone.isValidZone(name);
}

/** Today's date in this zone, as `YYYY-MM-DD`. */
export function today(zone: string): string {
  return DateTime.fromJSDate(now(), { zone }).toISODate()!;
}

/** The date this many calendar days after (or before) a `YYYY-MM-DD` date. */
export function addDays(date: string, days: number): string {
  return DateTime.fromISO(date, { zone: "UTC" }).plus({ days }).toISODate()!;
}

/**
 * Now moved by this many calendar days in this zone, at the same wall-clock time (as PHP's `strtotime("-400 days")`
 * in legacy's reset script).
 */
export function nowPlusDays(zone: string, days: number): Date {
  return DateTime.fromJSDate(now(), { zone }).plus({ days }).toJSDate();
}

/** The seconds of elapsed time from a moment to now (legacy's `time() - $moment`). */
export function secondsSince(moment: Date): number {
  return (now().getTime() - moment.getTime()) / 1000;
}

/** The moment this many seconds of elapsed time after another. */
export function plusSeconds(moment: Date, seconds: number): Date {
  return new Date(moment.getTime() + seconds * 1000);
}

// The names are written out rather than taken from Luxon's toFormat: its names come from the runtime's locale data,
// which differs between Node builds (some shorten September to "Sept"), and the pages must match PHP's English names.
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** A `YYYY-MM-DD` date as the list writes it, "Mon 14 Dec 2026" (PHP's `D j M Y`, English whatever the locale). */
export function listDate(date: string): string {
  const d = DateTime.fromISO(date, { zone: "UTC" });
  return `${DAYS[d.weekday - 1]} ${d.day} ${MONTHS[d.month - 1]} ${d.year}`;
}

const LONG_DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const LONG_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/**
 * A `YYYY-MM-DD` date as the booking page and the mail write it, "Monday 14 December 2026" (PHP's `l j F Y`,
 * legacy's nice_date in includes/common.php:58-60 at cd6344d, English whatever the locale).
 */
export function longDate(date: string): string {
  const d = DateTime.fromISO(date, { zone: "UTC" });
  return `${LONG_DAYS[d.weekday - 1]} ${d.day} ${LONG_MONTHS[d.month - 1]} ${d.year}`;
}

/**
 * The moment booking for a seminar on this date closes (A26): the start of the day before in the site zone, plus the
 * closing hour counted as elapsed hours, as legacy computes it (`strtotime(date . ' -1 day') + hour * 3600`,
 * signup.php:16 at cd6344d). On a clock-change day that is not the closing hour on the clock (S-03.01.06).
 */
export function closingInstant(date: string, zone: string, closeHour: number): Date {
  const dayBefore = DateTime.fromISO(date, { zone }).minus({ days: 1 }).startOf("day");
  return plusSeconds(dayBefore.toJSDate(), closeHour * 3600);
}

/** Whether booking for a seminar on this date has closed now (from the closing instant on). */
export function bookingClosed(date: string, zone: string, closeHour: number): boolean {
  return now().getTime() >= closingInstant(date, zone, closeHour).getTime();
}
