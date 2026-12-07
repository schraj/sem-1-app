import { test, expect, uniq, accountsFor, SEMINARS, cancelLinkIn, cancelBookingsMailedAfter } from "../fixtures";
import type { Driver, Account, MailMark } from "../fixtures";

// F-03.01 Booking form and rules: the test that reloads a confirmation. Its new-side result is an operator-directed
// difference (docs/differences.md D-17) that no exception kind covers; it waits here for that decision.
const { fiona } = accountsFor["F-03.01"];

const { copyright } = SEMINARS;
const DUPLICATE = "You already have a place on this seminar.";
const booked = (email: string) => `Thank you, your place is booked. A confirmation has been sent to ${email}.`;

/** The cancel links of every confirmation mail this account received after the mark. */
async function linksSince(driver: Driver, account: Account, since: MailMark): Promise<string[]> {
  return (await driver.readMailsTo(account.email, since)).map(cancelLinkIn);
}

test.describe("[S-03.01.08] One active place per person", () => {
  // On the new application a reload of a hydrated result asks for the list instead (operator-directed difference,
  // docs/system-design.md section 14).
  test("reloading the confirmation sends the booking again: the duplicate message, and nothing more is booked", async ({ driver }) => {
    const since = await driver.markMailbox();
    try {
      await driver.signInAs(fiona);
      await driver.chooseSeminar(copyright.title);
      await driver.submitBooking(uniq("e03"));
      expect((await driver.readPage()).blocks).toContain(booked(fiona.email));
      await driver.reloadPage();
      const page = await driver.readPage();
      expect(page.heading).toBe(copyright.title);
      expect(page.blocks).toContain(DUPLICATE);
      expect(await linksSince(driver, fiona, since)).toHaveLength(1);
    } finally {
      await cancelBookingsMailedAfter(driver, [fiona], since);
    }
  });
});
