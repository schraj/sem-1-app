import { test, expect, uniq, accountsFor } from "../fixtures";

// F-03.02 Confirmation mail. Account: Priya (seeded places on Ethics in Fieldwork and Open Access Publishing). The
// tests that book a place (and cancel it through its mailed link before they end) are in e2e/pending/ until the cancel
// page is built.
const { priya } = accountsFor["F-03.02"];

test.describe("[S-03.02.01] Who gets the confirmation mail", () => {
  test("a refused booking sends no mail", async ({ driver }) => {
    const since = await driver.markMailbox();
    await driver.signInAs(priya);
    // Priya has a place on Open Access Publishing (seeded): the booking is refused as a second place.
    await driver.chooseSeminar("Open Access Publishing");
    await driver.submitBooking(uniq("e03"));
    expect((await driver.readPage()).blocks).toContain("You already have a place on this seminar.");
    expect(await driver.readMailsTo(priya.email, since)).toEqual([]);
  });
});
