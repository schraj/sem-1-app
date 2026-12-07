import { test, expect, uniq, accountsFor } from "../fixtures";

// F-03.03 Cancelling a booking from the link. Accounts: Tom and David. Every booking a test makes is cancelled again
// through its own mailed link before the test ends, so the places shown stay as seeded.
const { tom, david } = accountsFor["F-03.03"];

type Person = { email: string; password: string; name: string };
type Actor = {
  signInAs(account: Person): Promise<void>;
  signOut(): Promise<void>;
  chooseSeminar(title: string): Promise<void>;
  submitBooking(dietary: string): Promise<void>;
  openSite(): Promise<void>;
  openAddress(address: string): Promise<void>;
  confirmCancellation(): Promise<void>;
  readPage(): Promise<{ heading: string; blocks: string[]; links: string[]; buttons: string[] }>;
  readSeminarList(): Promise<{ rows: { title: string; places: string }[] }>;
  readMailsTo(email: string, since: Date): Promise<{ body: string; received: string; raw: string }[]>;
};

const OWN_ADDRESSES = [tom.email, david.email];
/**
 * A moment in the test from which its own mails are read. The mail reader also returns mails from up to a second
 * before the moment given, so the mails already there for this file's addresses are noted and left out.
 */
type Mark = { at: Date; seen: Set<string> };
const mailKey = (mail: { received: string; raw: string }) => `${mail.received}\n${mail.raw}`;
async function mark(driver: Actor): Promise<Mark> {
  const at = new Date();
  const seen = new Set<string>();
  for (const email of OWN_ADDRESSES) for (const mail of await driver.readMailsTo(email, at)) seen.add(mailKey(mail));
  return { at, seen };
}
/** The mails to this address since the mark, oldest first. */
async function mailsTo<M extends { received: string; raw: string }>(driver: { readMailsTo(email: string, since: Date): Promise<M[]> }, email: string, since: Mark): Promise<M[]> {
  return (await driver.readMailsTo(email, since.at)).filter((mail) => !since.seen.has(mailKey(mail)));
}

/** The seminar's date as the pages write it ('Monday 14 December 2026'), the given number of days from today in London. */
function longDate(daysFromToday: number): string {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", year: "numeric", month: "numeric", day: "numeric" }).formatToParts(new Date());
  const part = (type: string) => Number(parts.find((p) => p.type === type)!.value);
  const day = new Date(Date.UTC(part("year"), part("month") - 1, part("day") + daysFromToday));
  const name = (options: Intl.DateTimeFormatOptions) => day.toLocaleDateString("en-GB", { ...options, timeZone: "UTC" });
  return `${name({ weekday: "long" })} ${day.getUTCDate()} ${name({ month: "long" })} ${day.getUTCFullYear()}`;
}

const COPYRIGHT = "Copyright for Teaching"; // seeded: +7 days, 15:00, Library Seminar Room
const question = (name: string) => `Cancel the place for ${name} at ${COPYRIGHT} on ${longDate(7)} at 15:00?`;
const CANCELLED = `Your place at ${COPYRIGHT} has been cancelled. Thank you for letting us know.`;
const NOT_FOUND = "This booking could not be found, or it has already been cancelled.";
const CONFIRM = "Yes, cancel my place";
const BACK = "Back to the list";
const LINK_INTRO = "If you can no longer come, please cancel so that someone else can have the place:";

/** The cancel link of a confirmation mail: the line after the sentence that introduces it. */
function cancelLinkIn(mail: { body: string }): string {
  const lines = mail.body.split(/\r?\n/);
  const at = lines.indexOf(LINK_INTRO);
  const link = at < 0 ? undefined : lines[at + 1];
  if (!link) throw new Error("the confirmation mail has no cancel link");
  return link;
}

/** The mailed link as a person edits it by hand: the identifier at its end replaced by what `edit` makes of it. */
function editIdentifier(link: string, edit: (identifier: string) => string): string {
  const at = link.lastIndexOf("=") + 1;
  if (at === 0) throw new Error(`the link ${link} has no identifier to edit`);
  return link.slice(0, at) + edit(link.slice(at));
}

/** One below this identifier, as a person counts down the last character: 13 → 12, 20 → 19, …b → …a. */
function countDown(identifier: string): string {
  const chars = [...identifier];
  for (let i = chars.length - 1; i >= 0; i--) {
    const char = chars[i]!;
    if (char !== "0") {
      chars[i] = String.fromCharCode(char.charCodeAt(0) - 1);
      return chars.join("");
    }
    chars[i] = "9";
  }
  return chars.join("");
}

/** Signs in as this person, books Copyright for Teaching, signs out again, and returns the booking's cancel link. */
async function book(driver: Actor, person: Person): Promise<string> {
  const since = await mark(driver);
  await driver.signInAs(person);
  await driver.chooseSeminar(COPYRIGHT);
  await driver.submitBooking(uniq("e03"));
  await driver.signOut();
  const [mail, ...more] = await mailsTo(driver, person.email, since);
  if (!mail || more.length) throw new Error(`setup: not exactly one confirmation mail for ${person.email}`);
  return cancelLinkIn(mail);
}

/** Cancels each booking through its mailed link, where the link still offers to cancel it. */
async function cancelAll(driver: Actor, people: Person[], since: Mark) {
  for (const person of people) {
    for (const mail of await mailsTo(driver, person.email, since)) {
      await driver.openAddress(cancelLinkIn(mail));
      if ((await driver.readPage()).buttons.includes(CONFIRM)) await driver.confirmCancellation();
    }
  }
}

/** What the list shows in the Places column for Copyright for Teaching. */
async function placesLeft(driver: Actor): Promise<string> {
  await driver.openSite();
  const row = (await driver.readSeminarList()).rows.find((r) => r.title === COPYRIGHT);
  if (!row) throw new Error(`the list shows no seminar ${COPYRIGHT}`);
  return row.places;
}

test.describe("[S-03.03.01] Open a booking from its cancel link", () => {
  test("opening the link signed out shows whose place at which seminar and when, and a button to cancel it @smoke", async ({ driver }) => {
    const since = await mark(driver);
    try {
      const link = await book(driver, tom);
      await driver.openAddress(link);
      const page = await driver.readPage();
      expect(page.heading).toBe("Cancel a place");
      expect(page.blocks).toEqual([question("Tom Okafor"), BACK]);
      expect(page.buttons).toEqual([CONFIRM]);
      expect(page.links).toEqual(["Back to the list"]);
    } finally {
      await cancelAll(driver, [tom], since);
    }
  });

  test("opening the link signed in shows the same", async ({ driver }) => {
    const since = await mark(driver);
    try {
      const link = await book(driver, tom);
      await driver.signInAs(tom);
      await driver.openAddress(link);
      const page = await driver.readPage();
      expect(page.heading).toBe("Cancel a place");
      expect(page.blocks).toEqual([question("Tom Okafor"), BACK]);
      expect(page.buttons).toEqual([CONFIRM]);
    } finally {
      await cancelAll(driver, [tom], since);
    }
  });

  test("another member who has the link sees the booking: no sign-in or ownership is checked", async ({ driver }) => {
    const since = await mark(driver);
    try {
      const link = await book(driver, tom);
      await driver.signInAs(david);
      await driver.openAddress(link);
      const page = await driver.readPage();
      expect(page.blocks).toEqual([question("Tom Okafor"), BACK]);
      expect(page.buttons).toEqual([CONFIRM]);
    } finally {
      await cancelAll(driver, [tom], since);
    }
  });

  // B-08 (A11, legacy-bug): legacy's link carries the booking's sequential number, so a person who counts it down
  // reaches the booking made just before, someone else's, and can cancel it.
  test("a link edited to the booking made just before shows that booking and cancels it", async ({ driver }) => {
    const since = await mark(driver);
    try {
      const tomsLink = await book(driver, tom);
      const davidsLink = await book(driver, david);
      await driver.openAddress(editIdentifier(davidsLink, countDown));
      expect((await driver.readPage()).blocks).toEqual([question("Tom Okafor"), BACK]);
      await driver.confirmCancellation();
      expect((await driver.readPage()).blocks).toEqual([CANCELLED, BACK]);
      await driver.openAddress(tomsLink);
      expect((await driver.readPage()).blocks).toEqual([NOT_FOUND, BACK]);
    } finally {
      await cancelAll(driver, [tom, david], since);
    }
  });

  test("a link edited to the booking made just before finds no booking @new-only", async ({ driver }) => {
    const since = await mark(driver);
    try {
      const tomsLink = await book(driver, tom);
      const davidsLink = await book(driver, david);
      await driver.openAddress(editIdentifier(davidsLink, countDown));
      const page = await driver.readPage();
      expect(page.blocks).toEqual([NOT_FOUND, BACK]);
      expect(page.buttons).toEqual([]);
      await driver.openAddress(tomsLink);
      expect((await driver.readPage()).blocks).toEqual([question("Tom Okafor"), BACK]);
    } finally {
      await cancelAll(driver, [tom, david], since);
    }
  });

  test("opening the link changes nothing", async ({ driver }) => {
    const since = await mark(driver);
    try {
      const link = await book(driver, tom);
      const before = await placesLeft(driver);
      await driver.openAddress(link);
      await driver.openAddress(link);
      expect(await placesLeft(driver)).toBe(before);
      await driver.openAddress(link);
      expect((await driver.readPage()).buttons).toEqual([CONFIRM]);
    } finally {
      await cancelAll(driver, [tom], since);
    }
  });
});

test.describe("[S-03.03.02] Confirm the cancellation", () => {
  test("confirming cancels the place and thanks the person @smoke", async ({ driver }) => {
    const since = await mark(driver);
    try {
      const link = await book(driver, tom);
      await driver.openAddress(link);
      await driver.confirmCancellation();
      const page = await driver.readPage();
      expect(page.heading).toBe("Cancel a place");
      expect(page.blocks).toEqual([CANCELLED, BACK]);
      expect(page.buttons).toEqual([]);
      expect(page.links).toEqual(["Back to the list"]);
    } finally {
      await cancelAll(driver, [tom], since);
    }
  });

  test("the place is free at once: the places left go back up by one", async ({ driver }) => {
    const since = await mark(driver);
    try {
      const before = Number.parseInt(await placesLeft(driver), 10);
      const link = await book(driver, tom);
      expect(await placesLeft(driver)).toBe(`${before - 1} left`);
      await driver.openAddress(link);
      await driver.confirmCancellation();
      expect(await placesLeft(driver)).toBe(`${before} left`);
    } finally {
      await cancelAll(driver, [tom], since);
    }
  });

  test("anyone can confirm without signing in, and nobody is mailed", async ({ driver }) => {
    const since = await mark(driver);
    try {
      const link = await book(driver, tom);
      const cancelled = await mark(driver);
      await driver.openAddress(link);
      await driver.confirmCancellation();
      expect((await driver.readPage()).blocks).toEqual([CANCELLED, BACK]);
      expect(await mailsTo(driver, tom.email, cancelled)).toEqual([]);
    } finally {
      await cancelAll(driver, [tom], since);
    }
  });

  // B-16 (A8, legacy-bug): legacy's cancel form carries no protection against a submission from another site.
  test("a cancel form sent from another site cancels the place", async ({ driver }) => {
    const since = await mark(driver);
    try {
      const link = await book(driver, tom);
      await driver.openAddress(link);
      await driver.sendFormFromAnotherSite();
      expect((await driver.readPage()).blocks).toEqual([CANCELLED, BACK]);
      await driver.openAddress(link);
      expect((await driver.readPage()).blocks).toEqual([NOT_FOUND, BACK]);
    } finally {
      await cancelAll(driver, [tom], since);
    }
  });

  test("a cancel form sent from another site cancels nothing @new-only", async ({ driver }) => {
    const since = await mark(driver);
    try {
      const link = await book(driver, tom);
      await driver.openAddress(link);
      await driver.sendFormFromAnotherSite();
      expect((await driver.readPage()).blocks).not.toContain(CANCELLED);
      await driver.openAddress(link);
      expect((await driver.readPage()).blocks).toEqual([question("Tom Okafor"), BACK]);
    } finally {
      await cancelAll(driver, [tom], since);
    }
  });
});

test.describe("[S-03.03.03] Booking not found or already cancelled", () => {
  test("the link of a booking already cancelled says it could not be found, with no button", async ({ driver }) => {
    const since = await mark(driver);
    try {
      const link = await book(driver, tom);
      await driver.openAddress(link);
      await driver.confirmCancellation();
      await driver.openAddress(link);
      const page = await driver.readPage();
      expect(page.heading).toBe("Cancel a place");
      expect(page.blocks).toEqual([NOT_FOUND, BACK]);
      expect(page.buttons).toEqual([]);
    } finally {
      await cancelAll(driver, [tom], since);
    }
  });

  test("a link whose identifier is 0, negative, not a number, unknown or empty says the same", async ({ driver }) => {
    const since = await mark(driver);
    try {
      const link = await book(driver, tom);
      for (const identifier of ["0", "-1", "abc", "99999999", ""]) {
        await driver.openAddress(editIdentifier(link, () => identifier));
        const page = await driver.readPage();
        expect(page.blocks, `identifier "${identifier}"`).toEqual([NOT_FOUND, BACK]);
        expect(page.buttons, `identifier "${identifier}"`).toEqual([]);
      }
    } finally {
      await cancelAll(driver, [tom], since);
    }
  });

  // On the new application the reload of a hydrated result asks for the page again instead of re-sending the form
  // (operator-directed difference, docs/system-design.md section 14); the message is the same.
  test("confirming a second time, by reloading after cancelling, gives the message and changes nothing", async ({ driver }) => {
    const since = await mark(driver);
    try {
      const before = await placesLeft(driver);
      const link = await book(driver, tom);
      await driver.openAddress(link);
      await driver.confirmCancellation();
      await driver.reloadPage();
      const page = await driver.readPage();
      expect(page.blocks).toEqual([NOT_FOUND, BACK]);
      expect(page.buttons).toEqual([]);
      expect(await placesLeft(driver)).toBe(before);
    } finally {
      await cancelAll(driver, [tom], since);
    }
  });

  test("every state of the page ends with a Back to the list link, which leads to the list", async ({ driver }) => {
    const since = await mark(driver);
    try {
      const link = await book(driver, tom);
      await driver.openAddress(link);
      expect((await driver.readPage()).links).toEqual(["Back to the list"]);
      await driver.confirmCancellation();
      expect((await driver.readPage()).links).toEqual(["Back to the list"]);
      await driver.openAddress(link);
      expect((await driver.readPage()).links).toEqual(["Back to the list"]);
      await driver.followLink("Back to the list");
      expect((await driver.readSeminarList()).rows.map((r) => r.title)).toContain(COPYRIGHT);
    } finally {
      await cancelAll(driver, [tom], since);
    }
  });
});

test.describe("[S-03.03.05] Book again after cancelling", () => {
  test("a member whose place was cancelled can book again: a new booking, a new mail and a new link", async ({ driver }) => {
    const since = await mark(driver);
    try {
      const first = await book(driver, tom);
      await driver.openAddress(first);
      await driver.confirmCancellation();
      const second = await book(driver, tom);
      expect(second).not.toBe(first);
      expect(await mailsTo(driver, tom.email, since)).toHaveLength(2);
      await driver.openAddress(second);
      expect((await driver.readPage()).blocks).toEqual([question("Tom Okafor"), BACK]);
    } finally {
      await cancelAll(driver, [tom], since);
    }
  });

  test("the old link keeps saying the booking could not be found: a cancelled booking cannot be restored", async ({ driver }) => {
    const since = await mark(driver);
    try {
      const first = await book(driver, tom);
      await driver.openAddress(first);
      await driver.confirmCancellation();
      const second = await book(driver, tom);
      await driver.openAddress(first);
      expect((await driver.readPage()).blocks).toEqual([NOT_FOUND, BACK]);
      await driver.openAddress(second);
      await driver.confirmCancellation();
      await driver.openAddress(first);
      expect((await driver.readPage()).blocks).toEqual([NOT_FOUND, BACK]);
    } finally {
      await cancelAll(driver, [tom], since);
    }
  });
});

test.describe("[S-03.03.06] How the booking number of a cancel request is read", () => {
  // Legacy reads the number by its leading digits. The new link carries no number (B-08, A11): this pin belongs with
  // the B-08 difference.
  test("letters added after the number in the link still open the booking", async ({ driver }) => {
    const since = await mark(driver);
    try {
      const link = await book(driver, tom);
      await driver.openAddress(editIdentifier(link, (identifier) => `${identifier}abc`));
      expect((await driver.readPage()).blocks).toEqual([question("Tom Okafor"), BACK]);
    } finally {
      await cancelAll(driver, [tom], since);
    }
  });

  test("the mailed link, with its double slash before the cancel page, opens the booking", async ({ driver }) => {
    const since = await mark(driver);
    try {
      const link = await book(driver, tom);
      expect(new URL(link).pathname.startsWith("//")).toBe(true);
      await driver.openAddress(link);
      expect((await driver.readPage()).blocks).toEqual([question("Tom Okafor"), BACK]);
    } finally {
      await cancelAll(driver, [tom], since);
    }
  });
});
