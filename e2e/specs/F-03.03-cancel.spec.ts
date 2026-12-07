import { test, expect, uniq, accountsFor, SEMINARS, longDate, cancelLinkIn, placesShownFor, cancelBookingsMailedAfter } from "../fixtures";
import type { Account, Driver } from "../fixtures";

// F-03.03 Cancelling a booking from the link. Accounts: Tom and David. Every booking a test makes is cancelled again
// through its own mailed link before the test ends, so the places shown stay as seeded.
const { tom, david } = accountsFor["F-03.03"];

const { copyright } = SEMINARS;
const COPYRIGHT = copyright.title;
const question = (name: string) => `Cancel the place for ${name} at ${COPYRIGHT} on ${longDate(copyright.day)} at ${copyright.time}?`;
const CANCELLED = `Your place at ${COPYRIGHT} has been cancelled. Thank you for letting us know.`;
const NOT_FOUND = "This booking could not be found, or it has already been cancelled.";
const CONFIRM = "Yes, cancel my place";
const BACK = "Back to the list";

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
async function book(driver: Driver, person: Account): Promise<string> {
  const since = await driver.markMailbox();
  await driver.signInAs(person);
  await driver.chooseSeminar(COPYRIGHT);
  await driver.submitBooking(uniq("e03"));
  await driver.signOut();
  const [mail, ...more] = await driver.readMailsTo(person.email, since);
  if (!mail || more.length) throw new Error(`setup: not exactly one confirmation mail for ${person.email}`);
  return cancelLinkIn(mail);
}

test.describe("[S-03.03.01] Open a booking from its cancel link", () => {
  test("opening the link signed out shows whose place at which seminar and when, and a button to cancel it @smoke", { tag: ["@A1", "@A11"] }, async ({ driver }) => {
    const since = await driver.markMailbox();
    try {
      const link = await book(driver, tom);
      await driver.openAddress(link);
      const page = await driver.readPage();
      expect(page.heading).toBe("Cancel a place");
      expect(page.blocks).toEqual([question("Tom Okafor"), BACK]);
      expect(page.buttons).toEqual([CONFIRM]);
      expect(page.links).toEqual(["Back to the list"]);
    } finally {
      await cancelBookingsMailedAfter(driver, [tom], since);
    }
  });

  test("opening the link signed in shows the same", { tag: ["@A11"] }, async ({ driver }) => {
    const since = await driver.markMailbox();
    try {
      const link = await book(driver, tom);
      await driver.signInAs(tom);
      await driver.openAddress(link);
      const page = await driver.readPage();
      expect(page.heading).toBe("Cancel a place");
      expect(page.blocks).toEqual([question("Tom Okafor"), BACK]);
      expect(page.buttons).toEqual([CONFIRM]);
    } finally {
      await cancelBookingsMailedAfter(driver, [tom], since);
    }
  });

  test("another member who has the link sees the booking: no sign-in or ownership is checked", { tag: ["@A11"] }, async ({ driver }) => {
    const since = await driver.markMailbox();
    try {
      const link = await book(driver, tom);
      await driver.signInAs(david);
      await driver.openAddress(link);
      const page = await driver.readPage();
      expect(page.blocks).toEqual([question("Tom Okafor"), BACK]);
      expect(page.buttons).toEqual([CONFIRM]);
    } finally {
      await cancelBookingsMailedAfter(driver, [tom], since);
    }
  });

  // B-08 (A11, legacy-bug): legacy's link carries the booking's sequential number, so a person who counts it down
  // reaches the booking made just before, someone else's, and can cancel it.
  test("a link edited to the booking made just before shows that booking and cancels it @legacy-only", async ({ driver }) => {
    const since = await driver.markMailbox();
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
      await cancelBookingsMailedAfter(driver, [tom, david], since);
    }
  });

  test("a link edited to the booking made just before finds no booking @new-only", { tag: ["@A11"] }, async ({ driver }) => {
    const since = await driver.markMailbox();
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
      await cancelBookingsMailedAfter(driver, [tom, david], since);
    }
  });

  test("opening the link changes nothing", async ({ driver }) => {
    const since = await driver.markMailbox();
    try {
      const link = await book(driver, tom);
      const before = await placesShownFor(driver, COPYRIGHT);
      await driver.openAddress(link);
      await driver.openAddress(link);
      expect(await placesShownFor(driver, COPYRIGHT)).toBe(before);
      await driver.openAddress(link);
      expect((await driver.readPage()).buttons).toEqual([CONFIRM]);
    } finally {
      await cancelBookingsMailedAfter(driver, [tom], since);
    }
  });
});

test.describe("[S-03.03.02] Confirm the cancellation", () => {
  test("confirming cancels the place and thanks the person @smoke", { tag: ["@A11", "@A25"] }, async ({ driver }) => {
    const since = await driver.markMailbox();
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
      await cancelBookingsMailedAfter(driver, [tom], since);
    }
  });

  test("the place is free at once: the places left go back up by one", async ({ driver }) => {
    const since = await driver.markMailbox();
    try {
      const before = Number.parseInt(await placesShownFor(driver, COPYRIGHT), 10);
      const link = await book(driver, tom);
      expect(await placesShownFor(driver, COPYRIGHT)).toBe(`${before - 1} left`);
      await driver.openAddress(link);
      await driver.confirmCancellation();
      expect(await placesShownFor(driver, COPYRIGHT)).toBe(`${before} left`);
    } finally {
      await cancelBookingsMailedAfter(driver, [tom], since);
    }
  });

  test("anyone can confirm without signing in, and nobody is mailed", { tag: ["@A1", "@A11"] }, async ({ driver }) => {
    const since = await driver.markMailbox();
    try {
      const link = await book(driver, tom);
      const cancelled = await driver.markMailbox();
      await driver.openAddress(link);
      await driver.confirmCancellation();
      expect((await driver.readPage()).blocks).toEqual([CANCELLED, BACK]);
      expect(await driver.readMailsTo(tom.email, cancelled)).toEqual([]);
    } finally {
      await cancelBookingsMailedAfter(driver, [tom], since);
    }
  });

  // B-16 (A8, legacy-bug): legacy's cancel form carries no protection against a submission from another site.
  test("a cancel form sent from another site cancels the place @legacy-only", async ({ driver }) => {
    const since = await driver.markMailbox();
    try {
      const link = await book(driver, tom);
      await driver.openAddress(link);
      await driver.sendFormFromAnotherSite();
      expect((await driver.readPage()).blocks).toEqual([CANCELLED, BACK]);
      await driver.openAddress(link);
      expect((await driver.readPage()).blocks).toEqual([NOT_FOUND, BACK]);
    } finally {
      await cancelBookingsMailedAfter(driver, [tom], since);
    }
  });

  test("a cancel form sent from another site cancels nothing @new-only", { tag: ["@A8", "@QR-24"] }, async ({ driver }) => {
    const since = await driver.markMailbox();
    try {
      const link = await book(driver, tom);
      await driver.openAddress(link);
      await driver.sendFormFromAnotherSite();
      expect((await driver.readPage()).blocks).not.toContain(CANCELLED);
      await driver.openAddress(link);
      expect((await driver.readPage()).blocks).toEqual([question("Tom Okafor"), BACK]);
    } finally {
      await cancelBookingsMailedAfter(driver, [tom], since);
    }
  });
});

test.describe("[S-03.03.03] Booking not found or already cancelled", { tag: ["@A11"] }, () => {
  test("the link of a booking already cancelled says it could not be found, with no button", async ({ driver }) => {
    const since = await driver.markMailbox();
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
      await cancelBookingsMailedAfter(driver, [tom], since);
    }
  });

  test("a link whose identifier is 0, negative, not a number, unknown or empty says the same", async ({ driver }) => {
    const since = await driver.markMailbox();
    try {
      const link = await book(driver, tom);
      for (const identifier of ["0", "-1", "abc", "99999999", ""]) {
        await driver.openAddress(editIdentifier(link, () => identifier));
        const page = await driver.readPage();
        expect(page.blocks, `identifier "${identifier}"`).toEqual([NOT_FOUND, BACK]);
        expect(page.buttons, `identifier "${identifier}"`).toEqual([]);
      }
    } finally {
      await cancelBookingsMailedAfter(driver, [tom], since);
    }
  });

  // On the new application the reload of a hydrated result asks for the page again instead of re-sending the form
  // (operator-directed difference, docs/system-design.md section 14); the message is the same.
  test("confirming a second time, by reloading after cancelling, gives the message and changes nothing", async ({ driver }) => {
    const since = await driver.markMailbox();
    try {
      const before = await placesShownFor(driver, COPYRIGHT);
      const link = await book(driver, tom);
      await driver.openAddress(link);
      await driver.confirmCancellation();
      await driver.reloadPage();
      const page = await driver.readPage();
      expect(page.blocks).toEqual([NOT_FOUND, BACK]);
      expect(page.buttons).toEqual([]);
      expect(await placesShownFor(driver, COPYRIGHT)).toBe(before);
    } finally {
      await cancelBookingsMailedAfter(driver, [tom], since);
    }
  });

  // On the new application a reload asks for the page again (D-17), so the test above sends no second confirmation
  // there; this one sends it on both applications, from the copy of the page a person still has open in another tab.
  test("confirming from a copy of the page opened before cancelling gives the message and changes nothing", { tag: ["@A12"] }, async ({ driver }) => {
    const since = await driver.markMailbox();
    try {
      const before = await placesShownFor(driver, COPYRIGHT);
      const link = await book(driver, tom);
      await driver.openAddress(link);
      await driver.openAddressInAnotherTab(link);
      await driver.confirmCancellation();
      expect((await driver.readPage()).blocks).toEqual([CANCELLED, BACK]);
      await driver.returnToFirstTab();
      await driver.confirmCancellation();
      const page = await driver.readPage();
      expect(page.blocks).toEqual([NOT_FOUND, BACK]);
      expect(page.buttons).toEqual([]);
      expect(await placesShownFor(driver, COPYRIGHT)).toBe(before);
    } finally {
      await cancelBookingsMailedAfter(driver, [tom], since);
    }
  });

  test("every state of the page ends with a Back to the list link, which leads to the list", async ({ driver }) => {
    const since = await driver.markMailbox();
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
      await cancelBookingsMailedAfter(driver, [tom], since);
    }
  });
});

test.describe("[S-03.03.05] Book again after cancelling", () => {
  test("a member whose place was cancelled can book again: a new booking, a new mail and a new link", async ({ driver }) => {
    const since = await driver.markMailbox();
    try {
      const first = await book(driver, tom);
      await driver.openAddress(first);
      await driver.confirmCancellation();
      const second = await book(driver, tom);
      expect(second).not.toBe(first);
      expect(await driver.readMailsTo(tom.email, since)).toHaveLength(2);
      await driver.openAddress(second);
      expect((await driver.readPage()).blocks).toEqual([question("Tom Okafor"), BACK]);
    } finally {
      await cancelBookingsMailedAfter(driver, [tom], since);
    }
  });

  test("the old link keeps saying the booking could not be found: a cancelled booking cannot be restored", { tag: ["@A11"] }, async ({ driver }) => {
    const since = await driver.markMailbox();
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
      await cancelBookingsMailedAfter(driver, [tom], since);
    }
  });
});

test.describe("[S-03.03.06] How the booking number of a cancel request is read", () => {
  // Legacy reads the number by its leading digits. The new link carries no number (B-08, A11): this pin belongs with
  // the B-08 difference.
  test("letters added after the number in the link still open the booking @legacy-only", async ({ driver }) => {
    const since = await driver.markMailbox();
    try {
      const link = await book(driver, tom);
      await driver.openAddress(editIdentifier(link, (identifier) => `${identifier}abc`));
      expect((await driver.readPage()).blocks).toEqual([question("Tom Okafor"), BACK]);
    } finally {
      await cancelBookingsMailedAfter(driver, [tom], since);
    }
  });

  test("letters added after the token in the link find no booking @new-only", { tag: ["@A11"] }, async ({ driver }) => {
    const since = await driver.markMailbox();
    try {
      const link = await book(driver, tom);
      await driver.openAddress(editIdentifier(link, (identifier) => `${identifier}abc`));
      const page = await driver.readPage();
      expect(page.blocks).toEqual([NOT_FOUND, BACK]);
      expect(page.buttons).toEqual([]);
      await driver.openAddress(link);
      expect((await driver.readPage()).blocks).toEqual([question("Tom Okafor"), BACK]);
    } finally {
      await cancelBookingsMailedAfter(driver, [tom], since);
    }
  });

  test("the mailed link, with its double slash before the cancel page, opens the booking", { tag: ["@A11"] }, async ({ driver }) => {
    const since = await driver.markMailbox();
    try {
      const link = await book(driver, tom);
      expect(new URL(link).pathname.startsWith("//")).toBe(true);
      await driver.openAddress(link);
      expect((await driver.readPage()).blocks).toEqual([question("Tom Okafor"), BACK]);
    } finally {
      await cancelBookingsMailedAfter(driver, [tom], since);
    }
  });
});
