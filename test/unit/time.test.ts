// The time module (A26, A34, DR-09): today in the site zone from the one application clock.
import { afterEach, describe, expect, it } from "vitest";
import { addDays, bookingClosed, closingInstant, listDate, longDate, now, nowPlusDays, plusSeconds, setClock, siteZone, today } from "../../server/time/time.server";

afterEach(() => setClock(undefined));
const at = (iso: string) => setClock(() => new Date(iso));

describe("[A26] the site zone and today", () => {
  it("[A26] [S-04.01.04] uses Europe/London when the setting is missing, the named zone when valid, and UTC otherwise", () => {
    expect(siteZone(null)).toBe("Europe/London");
    expect(siteZone("Europe/Dublin")).toBe("Europe/Dublin");
    expect(siteZone("America/New_York")).toBe("America/New_York");
    expect(siteZone("")).toBe("UTC");
    expect(siteZone("Mars/Olympus")).toBe("UTC");
  });

  it("[A26] gives today's date in the zone, which differs from UTC's around midnight in summer", () => {
    at("2026-07-01T23:30:00Z"); // 00:30 on 2 July in London
    expect(today("Europe/London")).toBe("2026-07-02");
    expect(today("UTC")).toBe("2026-07-01");
    at("2026-07-01T22:59:59Z");
    expect(today("Europe/London")).toBe("2026-07-01");
  });

  it("[A26] reads now from the application clock, which tests replace", () => {
    at("2026-03-29T00:00:00Z");
    expect(now().toISOString()).toBe("2026-03-29T00:00:00.000Z");
    setClock(undefined);
    expect(Math.abs(now().getTime() - new Date().getTime())).toBeLessThan(1000);
  });

  it("[A26] counts days on the calendar, across the clock changes", () => {
    expect(addDays("2026-03-28", 1)).toBe("2026-03-29");
    expect(addDays("2026-03-29", 1)).toBe("2026-03-30");
    expect(addDays("2026-10-25", -1)).toBe("2026-10-24");
    expect(addDays("2026-12-07", 30)).toBe("2027-01-06");
    expect(addDays("2026-12-07", -14)).toBe("2026-11-23");
  });

  it("moves now by calendar days at the same wall-clock time, and by elapsed seconds", () => {
    at("2026-04-10T09:00:00Z"); // 10:00 in London (summer time)
    expect(nowPlusDays("Europe/London", -20).toISOString()).toBe("2026-03-21T10:00:00.000Z"); // 10:00 in London (winter)
    expect(plusSeconds(new Date("2026-03-28T12:00:00Z"), 86400).toISOString()).toBe("2026-03-29T12:00:00.000Z");
  });
});

describe("[S-02.01.03] the list's date format", () => {
  it("[S-02.01.03] writes a date as legacy's list does (PHP `D j M Y`), for every weekday and month, in English", () => {
    expect(listDate("2026-12-14")).toBe("Mon 14 Dec 2026");
    expect(["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18", "2026-12-19", "2026-12-20"].map(listDate))
      .toEqual(["Mon 14 Dec 2026", "Tue 15 Dec 2026", "Wed 16 Dec 2026", "Thu 17 Dec 2026", "Fri 18 Dec 2026", "Sat 19 Dec 2026", "Sun 20 Dec 2026"]);
    expect(Array.from({ length: 12 }, (_, m) => listDate(`2027-${String(m + 1).padStart(2, "0")}-01`).split(" ")[2]))
      .toEqual(["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]);
    expect(listDate("2027-03-05")).toBe("Fri 5 Mar 2027");
    expect(listDate("2026-03-29")).toBe("Sun 29 Mar 2026");
  });
});

describe("[A26] the booking page's date and the closing instant", () => {
  it("[A26] [S-03.01.03] writes a date as PHP's 'l j F Y': full weekday, day without a leading zero, full month", () => {
    expect(longDate("2027-01-06")).toBe("Wednesday 6 January 2027");
    expect(longDate("2026-12-14")).toBe("Monday 14 December 2026");
    expect(longDate("2026-09-01")).toBe("Tuesday 1 September 2026");
    expect(["2026-06-07", "2026-06-08", "2026-06-09", "2026-06-10", "2026-06-11", "2026-06-12", "2026-06-13"].map((d) => longDate(d).split(" ")[0]))
      .toEqual(["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]);
    expect(Array.from({ length: 12 }, (_, i) => longDate(`2026-${String(i + 1).padStart(2, "0")}-15`).split(" ")[2]))
      .toEqual(["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]);
  });

  it("[A26] [QR-01] [S-03.01.05] closes at 17:00 on the day before in the site zone, on an ordinary summer and winter day", () => {
    expect(closingInstant("2026-07-10", "Europe/London", 17).toISOString()).toBe("2026-07-09T16:00:00.000Z"); // 17:00 BST
    expect(closingInstant("2026-12-14", "Europe/London", 17).toISOString()).toBe("2026-12-13T17:00:00.000Z"); // 17:00 GMT
    expect(closingInstant("2026-12-14", "UTC", 17).toISOString()).toBe("2026-12-13T17:00:00.000Z");
    expect(closingInstant("2026-12-14", "America/New_York", 17).toISOString()).toBe("2026-12-13T22:00:00.000Z");
    expect(closingInstant("2026-12-14", "Europe/London", 9).toISOString()).toBe("2026-12-13T09:00:00.000Z");
  });

  it("[A26] [S-03.01.06] counts the closing hour as elapsed hours from midnight: 18:00 BST before the spring change, 16:00 GMT before the autumn one", () => {
    expect(closingInstant("2027-03-29", "Europe/London", 17).toISOString()).toBe("2027-03-28T17:00:00.000Z"); // 18:00 BST
    expect(closingInstant("2027-11-01", "Europe/London", 17).toISOString()).toBe("2027-10-31T16:00:00.000Z"); // 16:00 GMT
  });

  it("[A26] counts an hour above 24 into the seminar's own day, as legacy's arithmetic does", () => {
    expect(closingInstant("2026-12-14", "Europe/London", 30).toISOString()).toBe("2026-12-14T06:00:00.000Z");
  });

  it("[A26] [S-03.01.05] is closed from the closing instant on, not before", () => {
    at("2026-12-13T16:59:59.999Z");
    expect(bookingClosed("2026-12-14", "Europe/London", 17)).toBe(false);
    at("2026-12-13T17:00:00.000Z");
    expect(bookingClosed("2026-12-14", "Europe/London", 17)).toBe(true);
    at("2026-12-20T12:00:00.000Z");
    expect(bookingClosed("2026-12-14", "Europe/London", 17)).toBe(true);
  });
});
