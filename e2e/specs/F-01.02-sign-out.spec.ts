import { test, expect, accountsFor, SEMINARS, signedInAs } from "../fixtures";

// F-01.02 Sign out. Account: jamal, signed in with only (never a wrong password, never a booking). That signing out
// leaves the count of wrong passwords as it was (S-01.02.01, fourth criterion) is shown by the lock test of
// S-01.01.04 in F-01.01-sign-in.spec.ts: only a lock makes the count visible, and the lock is that file's.
const { jamal } = accountsFor["F-01.02"];

const LIST = "Upcoming seminars";
const signedIn = signedInAs(jamal.name);
const { copyright } = SEMINARS;

test.describe("[S-01.02.01] Sign out", () => {
  test("signing out from the seminar list ends the sign-in and shows the list, with no message @smoke", async ({ driver }) => {
    await driver.openSite();
    const signedOutList = await driver.readSeminarList();
    await driver.startSignIn();
    await driver.submitSignIn(jamal.email, jamal.password);
    expect((await driver.readPage()).userBox).toBe(signedIn);
    await driver.signOut();
    const list = await driver.readSeminarList();
    expect(list.heading).toBe(LIST);
    expect(list.blocks).toEqual(signedOutList.blocks);
    expect((await driver.readPage()).userBox).toBe("Sign in");
  });

  test("signing out from the sign-in form goes to the list, not signed in", async ({ driver }) => {
    await driver.signInAs(jamal);
    await driver.openSignInWithDestination("/");
    expect((await driver.readPage()).userBox).toBe(signedIn);
    await driver.signOut();
    const page = await driver.readPage();
    expect(page.heading).toBe(LIST);
    expect(page.userBox).toBe("Sign in");
  });

  test("signing out when the sign-in has already ended simply goes to the list", async ({ driver }) => {
    await driver.signInAs(jamal);
    await driver.loseSession();
    // The page still offers "Sign out", as it did when it was drawn.
    expect((await driver.readPage()).userBox).toBe(signedIn);
    await driver.signOut();
    const page = await driver.readPage();
    expect(page.heading).toBe(LIST);
    expect(page.userBox).toBe("Sign in");
  });

  test("a link to sign out on another site signs the person out, with no confirmation (B-06 kept)", async ({ driver }) => {
    await driver.signInAs(jamal);
    await driver.signOutFromAnotherSite();
    const page = await driver.readPage();
    expect(page.heading).toBe(LIST);
    expect(page.userBox).toBe("Sign in");
    await driver.openSite();
    expect((await driver.readPage()).userBox).toBe("Sign in");
  });

  test("signing out from a seminar's booking form goes to the list, not signed in", async ({ driver }) => {
    await driver.signInAs(jamal);
    await driver.chooseSeminar(copyright.title);
    expect((await driver.readPage()).heading).toBe(copyright.title);
    await driver.signOut();
    const page = await driver.readPage();
    expect(page.heading).toBe(LIST);
    expect(page.userBox).toBe("Sign in");
  });

  test("after signing out, the booking form asks for sign-in again", { tag: ["@A1"] }, async ({ driver }) => {
    await driver.signInAs(jamal);
    await driver.signOut();
    await driver.chooseSeminar(copyright.title);
    const page = await driver.readPage();
    expect(page.heading).toBe("Sign in");
    expect(page.userBox).toBe("Sign in");
  });
});
