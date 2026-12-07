import { test, expect, accountsFor, uniq, SEMINARS, signedInAs } from "../fixtures";

// F-01.01 Sign in. Accounts: anna signs in; ruth (marked inactive, shared with F-03.01) only signs in; marek's count of
// wrong passwords is built up and every test that adds to it ends with marek signed in, which clears it; oliver is the
// one account locked (once per run: legacy's lock lasts 15 minutes, and the run starts from the seeded state).
// The tests of this feature that need only sign-in and the list are in e2e/specs/.
const { anna, ruth, marek, oliver } = accountsFor["F-01.01"];

const FAILED = "Sorry, that email address and password do not match our records.";
const HELP = "Forgotten your password? Please email staffdev@example.org.";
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

test.describe("[S-01.01.04] An account is locked for 15 minutes after five wrong passwords", () => {
  test("the fifth wrong password since the last sign-in, counted across a sign-out, locks the account; the right password then gets the one message", async ({ driver }) => {
    // The last successful sign-in clears the count.
    await driver.signInAs(oliver);
    expect((await driver.readPage()).userBox).toBe(signedInAs(oliver.name));
    // Two wrong passwords while signed in: each fails and leaves the sign-in as it was (S-01.01.08).
    await driver.openSignInWithDestination("/");
    for (let i = 0; i < 2; i++) {
      await driver.submitSignIn(oliver.email, `wrong-${i}`);
      const page = await driver.readPage();
      expect(page.blocks).toContain(FAILED);
      expect(page.userBox).toBe(signedInAs(oliver.name));
    }
    // Signing out does not clear the count (S-01.01.05, S-01.02.01): three more make five.
    await driver.signOut();
    await driver.startSignIn();
    for (let i = 2; i < 5; i++) {
      await driver.submitSignIn(oliver.email, `wrong-${i}`);
      expect((await driver.readPage()).blocks).toContain(FAILED);
    }
    const fifthWrong = await driver.readPage();
    await driver.submitSignIn(oliver.email, oliver.password);
    const rightWhileLocked = await driver.readPage();
    expect(rightWhileLocked).toEqual(fifthWrong);
    expect(rightWhileLocked.blocks).toEqual([FAILED, HELP]);
    expect(rightWhileLocked.userBox).toBe("Sign in");
    await driver.openSite();
    expect((await driver.readPage()).userBox).toBe("Sign in");
  });
});

test.describe("[S-01.01.05] Wrong passwords keep counting until a successful sign-in", () => {
  test("a successful sign-in clears the count: four wrong, the right one, four more wrong, and the right one still signs in", async ({ driver }) => {
    for (let round = 0; round < 2; round++) {
      await driver.openSite();
      await driver.startSignIn();
      for (let i = 0; i < 4; i++) {
        await driver.submitSignIn(marek.email, `wrong-${round}-${i}`);
        expect((await driver.readPage()).blocks).toContain(FAILED);
      }
      await driver.submitSignIn(marek.email, marek.password);
      expect((await driver.readPage()).userBox).toBe(signedInAs(marek.name));
      await driver.signOut();
    }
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
