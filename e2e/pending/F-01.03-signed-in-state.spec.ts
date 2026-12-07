import { test, expect, accountsFor, uniq, SEMINARS, signedInAs, cancelBookingsMailedAfter, cancelLinkIn } from "../fixtures";

// F-01.03 Signed-in state shown on every page. Account: li. A test that could book does so on Copyright for Teaching
// (open, 30 places, no seeded booking of li's) and cancels every booking mailed to li since it began through the
// mailed link before it ends, so the places shown stay as seeded. The tests that open the cancel page are in e2e/pending/
// until it is built.
const { li } = accountsFor["F-01.03"];

const SEMINAR = SEMINARS.copyright.title;
const signedIn = signedInAs(li.name);

test.describe("[S-01.03.01] Every page shows who is signed in", () => {
  test("the booking result and the cancel pages show it too", async ({ driver }) => {
    const since = await driver.markMailbox();
    try {
      await driver.signInAs(li);
      await driver.chooseSeminar(SEMINAR);
      await driver.submitBooking(uniq("e01"));
      expect((await driver.readPage()).userBox).toBe(signedIn);
      const [mail] = await driver.readMailsTo(li.email, since);
      expect(mail).toBeDefined();
      await driver.openAddress(cancelLinkIn(mail!));
      const question = await driver.readPage();
      expect(question.buttons).toEqual(["Yes, cancel my place"]);
      expect(question.userBox).toBe(signedIn);
      await driver.confirmCancellation();
      const done = await driver.readPage();
      expect(done.blocks).toContain(`Your place at ${SEMINAR} has been cancelled. Thank you for letting us know.`);
      expect(done.userBox).toBe(signedIn);
    } finally {
      await cancelBookingsMailedAfter(driver, [li], since);
    }
  });
});

test.describe("[S-01.03.02] Booking requires sign-in and returns to the seminar", () => {
  test("the cancel page opens and cancels without sign-in", async ({ driver }) => {
    const since = await driver.markMailbox();
    try {
      await driver.signInAs(li);
      await driver.chooseSeminar(SEMINAR);
      await driver.submitBooking(uniq("e01"));
      await driver.signOut();
      const [mail] = await driver.readMailsTo(li.email, since);
      expect(mail).toBeDefined();
      await driver.openAddress(cancelLinkIn(mail!));
      const question = await driver.readPage();
      expect(question.heading).toBe("Cancel a place");
      expect(question.buttons).toEqual(["Yes, cancel my place"]);
      expect(question.userBox).toBe("Sign in");
      await driver.confirmCancellation();
      const done = await driver.readPage();
      expect(done.blocks).toContain(`Your place at ${SEMINAR} has been cancelled. Thank you for letting us know.`);
      expect(done.userBox).toBe("Sign in");
    } finally {
      await cancelBookingsMailedAfter(driver, [li], since);
    }
  });
});
