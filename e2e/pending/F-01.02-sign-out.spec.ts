import { test, expect, accountsFor, SEMINARS } from "../fixtures";

// F-01.02 Sign out. Account: jamal, signed in with only (never a wrong password, never a booking). That signing out
// leaves the count of wrong passwords as it was (S-01.02.01, fourth criterion) is shown by the lock test of
// S-01.01.04 in F-01.01-sign-in.spec.ts: only a lock makes the count visible, and the lock is that file's.
const { jamal } = accountsFor["F-01.02"];

const LIST = "Upcoming seminars";
const { copyright } = SEMINARS;

test.describe("[S-01.02.01] Sign out", () => {
  test("signing out from a seminar's booking form goes to the list, not signed in", async ({ driver }) => {
    await driver.signInAs(jamal);
    await driver.chooseSeminar(copyright.title);
    expect((await driver.readPage()).heading).toBe(copyright.title);
    await driver.signOut();
    const page = await driver.readPage();
    expect(page.heading).toBe(LIST);
    expect(page.userBox).toBe("Sign in");
  });

  test("after signing out, the booking form asks for sign-in again", async ({ driver }) => {
    await driver.signInAs(jamal);
    await driver.signOut();
    await driver.chooseSeminar(copyright.title);
    const page = await driver.readPage();
    expect(page.heading).toBe("Sign in");
    expect(page.userBox).toBe("Sign in");
  });
});
