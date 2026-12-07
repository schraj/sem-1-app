import { test, expect, accountsFor, uniq, SEMINARS, signedInAs } from "../fixtures";

// F-01.01 Sign in. Accounts: anna signs in; ruth (marked inactive, shared with F-03.01) only signs in; marek's count of
// wrong passwords is built up and every test that adds to it ends with marek signed in, which clears it; oliver is the
// one account locked (once per run: legacy's lock lasts 15 minutes, and the run starts from the seeded state).
// The tests of this feature that need only sign-in, sign-out and the list are in e2e/specs/.
const { anna, ruth } = accountsFor["F-01.01"];

const FAILED = "Sorry, that email address and password do not match our records.";
const LIST = "Upcoming seminars";
const { copyright } = SEMINARS;
/** An email address that belongs to no account: attempts with it change no account's count. */
const unknownEmail = () => `${uniq("e01")}@example.org`;

test.describe("[S-01.01.03] Go on to the page that asked for sign-in", () => {
  test("signing in after being sent from a seminar's booking form arrives at that seminar's booking form", async ({ driver }) => {
    await driver.openSite();
    await driver.chooseSeminar(copyright.title);
    expect((await driver.readPage()).heading).toBe("Sign in");
    await driver.submitSignIn(anna.email, anna.password);
    const page = await driver.readPage();
    expect(page.heading).toBe(copyright.title);
    expect(page.buttons).toEqual(["Sign up"]);
    expect(page.userBox).toBe(signedInAs(anna.name));
  });

  test("with no destination given, signing in goes to the seminar list", async ({ driver }) => {
    await driver.openSite();
    await driver.chooseSeminar(copyright.title);
    await driver.openSite();
    await driver.startSignIn();
    await driver.submitSignIn(anna.email, anna.password);
    expect((await driver.readSeminarList()).heading).toBe(LIST);
  });

  test("the destination stays through a failed attempt, so the next successful one still arrives there", async ({ driver }) => {
    await driver.openSite();
    await driver.chooseSeminar(copyright.title);
    await driver.submitSignIn(unknownEmail(), "anything");
    expect((await driver.readPage()).blocks).toContain(FAILED);
    await driver.submitSignIn(anna.email, anna.password);
    const page = await driver.readPage();
    expect(page.heading).toBe(copyright.title);
    expect(page.userBox).toBe(signedInAs(anna.name));
  });
});

test.describe("[S-01.01.07] Inactive accounts sign in like active ones", () => {
  test("once signed in, an account marked inactive opens a seminar's booking form like any other", async ({ driver }) => {
    await driver.signInAs(ruth);
    await driver.chooseSeminar(copyright.title);
    const page = await driver.readPage();
    expect(page.heading).toBe(copyright.title);
    expect(page.blocks).toContain(`Name: ${ruth.name}`);
    expect(page.fields).toEqual([{ label: "Dietary needs (optional)", kind: "textarea", value: "" }]);
    expect(page.buttons).toEqual(["Sign up"]);
  });
});

test.describe("[S-01.01.11] The destination after sign-in is not checked", () => {
  test("a destination from a cookie named next takes precedence over the one the form carries", async ({ driver }) => {
    await driver.anotherSiteLeavesDestinationCookie("/");
    await driver.openSite();
    await driver.chooseSeminar(copyright.title);
    await driver.submitSignIn(anna.email, anna.password);
    const page = await driver.readPage();
    expect(page.heading).toBe(LIST);
    expect(page.userBox).toBe(signedInAs(anna.name));
  });
});
