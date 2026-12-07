import type { Account, Driver, Mail, MailMark } from "./drivers/driver";

/**
 * What two or more spec files need besides the driver: the seeded seminars, dates written as the pages write them, and
 * the steps a test takes to read and tidy up its own bookings. Specs import it through `../fixtures`. Nothing here
 * asserts, and nothing touches a page: helpers act and read only through the driver.
 */
export type { Account, Driver, Mail, MailMark, PageView, SeminarRow } from "./drivers/driver";

// --- The seeded seminars (e2e/README.md; legacy's setup/reset.php at cd6344d) --------------------------------------

/** One seeded seminar: its number on legacy, its day counted from today in Europe/London, and what the pages show. */
export type Seminar = {
  number: number;
  title: string;
  /** Days from today in Europe/London (negative: in the past). */
  day: number;
  time: string;
  room: string;
  capacity: number;
  /** "" when the seminar has none. */
  description: string;
};

export const SEMINARS = {
  statistics: {
    number: 1, title: "Statistics Refresher", day: 14, time: "10:00", room: "Maths Building 1.05", capacity: 20,
    description: "A gentle run through the basics for anyone who has to read or present figures.",
  },
  grantProposals: {
    number: 2, title: "Writing Grant Proposals", day: -14, time: "14:00", room: "Library Seminar Room", capacity: 15,
    description: "",
  },
  ethics: {
    number: 3, title: "Ethics in Fieldwork", day: 7, time: "13:30", room: "Arts Tower 4.12", capacity: 4,
    description: "Small group discussion. Please bring a case from your own work if you have one.",
  },
  dataManagement: {
    number: 4, title: "Introduction to Research Data Management", day: 0, time: "09:30", room: "Library Seminar Room", capacity: 25,
    description: "Storing, sharing and archiving research data.",
  },
  spreadsheets: {
    number: 5, title: "Spreadsheet Basics", day: -2, time: "10:00", room: "IT Training Room", capacity: 12,
    description: "",
  },
  presenting: {
    number: 6, title: "Presenting with Confidence", day: 1, time: "14:00", room: "Main Hall Room 2", capacity: 16,
    description: "Practical session, you will give a short talk.",
  },
  copyright: {
    number: 7, title: "Copyright for Teaching", day: 7, time: "15:00", room: "Library Seminar Room", capacity: 30,
    description: "What you can and cannot put on the course pages.",
  },
  openAccess: {
    number: 8, title: "Open Access Publishing", day: 30, time: "11:00", room: "Library Seminar Room", capacity: 25,
    description: "",
  },
} as const satisfies Record<string, Seminar>;

/** The seeded settings every page shows. */
export const SITE_NAME = "Staff Development Seminars";

// --- Dates ------------------------------------------------------------------------------------------------------

/** The calendar day this many days from today in Europe/London, as a UTC midnight to read its parts from. */
function dayFromToday(days: number): Date {
  const [y = 0, m = 0, d = 0] = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" })
    .format(new Date())
    .split("-")
    .map(Number);
  return new Date(Date.UTC(y, m - 1, d + days));
}
const named = (day: Date, options: Intl.DateTimeFormatOptions) => day.toLocaleDateString("en-GB", { ...options, timeZone: "UTC" });

/** The date this many days from today in Europe/London as the booking page and the mail write it: "Monday 14 December 2026". */
export function longDate(days: number): string {
  const day = dayFromToday(days);
  return `${named(day, { weekday: "long" })} ${day.getUTCDate()} ${named(day, { month: "long" })} ${day.getUTCFullYear()}`;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
// Written out: some versions of the locale data shorten September to "Sept".
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** The date this many days from today in Europe/London as the seminar list writes it: "Mon 14 Dec 2026". */
export function listDate(days: number): string {
  const day = dayFromToday(days);
  return `${WEEKDAYS[day.getUTCDay()]} ${day.getUTCDate()} ${MONTHS[day.getUTCMonth()]} ${day.getUTCFullYear()}`;
}

// --- What the pages say ---------------------------------------------------------------------------------------------

/** The top of every page for a signed-in person. */
export const signedInAs = (name: string) => `Signed in as ${name} | Sign out`;

/** The seeded seminars' rows of a list; seminars other tests create carry the run's prefix (`sem-1-`). */
export const seededRows = <T extends { title: string }>(rows: T[]): T[] => rows.filter((r) => !r.title.startsWith("sem-1-"));

// --- Mails and bookings -------------------------------------------------------------------------------------------

/** The sentence of a confirmation mail that introduces its cancel link. */
export const LINK_INTRO = "If you can no longer come, please cancel so that someone else can have the place:";

/** The value of a header of the mail as received ("" when it has none). */
export function header(mail: Mail, name: string): string {
  return mail.headers.find(([n]) => n === name)?.[1] ?? "";
}

/** The cancel link of a confirmation mail: the line after the sentence that introduces it. */
export function cancelLinkIn(mail: Pick<Mail, "body">): string {
  const lines = mail.body.split(/\r?\n/);
  const at = lines.indexOf(LINK_INTRO);
  const link = at < 0 ? undefined : lines[at + 1];
  if (!link) throw new Error("setup: the confirmation mail has no cancel link");
  return link;
}

/** What the list shows in the Places column for this seminar (opens the list first). */
export async function placesShownFor(driver: Driver, title: string): Promise<string> {
  await driver.openSite();
  const row = (await driver.readSeminarList()).rows.find((r) => r.title === title);
  if (!row) throw new Error(`setup: the list shows no seminar ${title}`);
  return row.places;
}

/**
 * Cancels, through its mailed link, every booking confirmed by mail to these people after the mark, where the link
 * still offers to cancel it. The tidy-up every booking test ends with, so the places shown stay as seeded.
 */
export async function cancelBookingsMailedAfter(driver: Driver, people: Account[], mark: MailMark): Promise<void> {
  for (const person of people) {
    for (const mail of await driver.readMailsTo(person.email, mark)) {
      await driver.openAddress(cancelLinkIn(mail));
      if ((await driver.readPage()).buttons.includes("Yes, cancel my place")) await driver.confirmCancellation();
    }
  }
}
