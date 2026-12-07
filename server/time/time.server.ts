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

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** A `YYYY-MM-DD` date as the list writes it, "Mon 14 Dec 2026" (PHP's `D j M Y`, English whatever the locale). */
export function listDate(date: string): string {
  const d = DateTime.fromISO(date, { zone: "UTC" });
  return `${DAYS[d.weekday - 1]} ${d.day} ${MONTHS[d.month - 1]} ${d.year}`;
}
