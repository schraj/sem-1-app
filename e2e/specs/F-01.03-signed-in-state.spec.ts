import { test, expect, accountsFor, SEMINARS, signedInAs } from "../fixtures";

// F-01.03 Signed-in state shown on every page. Account: li. The tests of this feature that also open a booking form
// or the cancel page are in e2e/pending/ until those are built.
const { li } = accountsFor["F-01.03"];

const LIST = "Upcoming seminars";
const SEMINAR = SEMINARS.copyright.title;
const signedIn = signedInAs(li.name);

test.describe("[S-01.03.01] Every page shows who is signed in", () => {
  test("a person not signed in sees Sign in, which leads to sign-in and then to the seminar list", async ({ driver }) => {
    await driver.openSite();
    expect((await driver.readPage()).userBox).toBe("Sign in");
    await driver.startSignIn();
    expect((await driver.readPage()).heading).toBe("Sign in");
    await driver.submitSignIn(li.email, li.password);
    const page = await driver.readPage();
    expect(page.heading).toBe(LIST);
    expect(page.userBox).toBe(signedIn);
  });
});

test.describe("[S-01.03.02] Booking requires sign-in and returns to the seminar", () => {
  test("the seminar list and the sign-in form open without sign-in", async ({ driver }) => {
    await driver.openSite();
    const list = await driver.readSeminarList();
    expect(list.heading).toBe(LIST);
    expect(list.rows.map((r) => r.title)).toContain(SEMINAR);
    await driver.startSignIn();
    const page = await driver.readPage();
    expect(page.heading).toBe("Sign in");
    expect(page.userBox).toBe("Sign in");
  });
});
