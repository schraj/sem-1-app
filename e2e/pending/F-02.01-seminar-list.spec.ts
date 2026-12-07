import { test, expect, accountsFor, SEMINARS } from "../fixtures";

const { sarah } = accountsFor["F-02.01"];

const { dataManagement, ethics, statistics } = SEMINARS;

// The tests of this feature that open a booking page wait here until it is built; the rest are in e2e/specs/.

test.describe("[S-02.01.05] Go from the list to booking a seminar", () => {
  test("leads a visitor who is not signed in to the sign-in form first", async ({ driver }) => {
    await driver.openSite();
    await driver.chooseSeminar(statistics.title);
    const page = await driver.readPage();
    expect(page.heading).toBe("Sign in");
    expect(page.fields.map((f) => f.label)).toEqual(["Email address", "Password"]);
  });

  test("leads a signed-in member of staff to the booking form of the seminar chosen, even when it is full", async ({ driver }) => {
    await driver.signInAs(sarah);
    await driver.openSite();
    await driver.chooseSeminar(ethics.title);
    const page = await driver.readPage();
    expect(page.heading).toBe(ethics.title);
    expect(page.buttons).toEqual(["Sign up"]);
  });

  test("leads to 'Sign-up for this seminar has closed.' for a seminar whose booking has closed", async ({ driver }) => {
    await driver.signInAs(sarah);
    await driver.openSite();
    await driver.chooseSeminar(dataManagement.title);
    const page = await driver.readPage();
    expect(page.heading).toBe(dataManagement.title);
    expect(page.blocks).toContain("Sign-up for this seminar has closed.");
    expect(page.buttons).toEqual([]);
  });
});
