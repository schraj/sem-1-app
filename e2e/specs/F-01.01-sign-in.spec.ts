import { test, expect, accountsFor, uniq, SEMINARS, signedInAs } from "../fixtures";

// F-01.01 Sign in. Accounts: anna signs in; ruth (marked inactive, shared with F-03.01) only signs in; marek's count of
// wrong passwords is built up and every test that adds to it ends with marek signed in, which clears it; oliver is the
// one account locked (once per run: legacy's lock lasts 15 minutes, and the run starts from the seeded state).
const { anna, ruth, marek, oliver } = accountsFor["F-01.01"];

const FAILED = "Sorry, that email address and password do not match our records.";
const HELP = "Forgotten your password? Please email staffdev@example.org.";
const LIST = "Upcoming seminars";
const { copyright } = SEMINARS;
/** An email address that belongs to no account: attempts with it change no account's count. */
const unknownEmail = () => `${uniq("e01")}@example.org`;

test.describe("[S-01.01.01] Sign in with email address and password", () => {
  test("a matching email address and password go to the seminar list, signed in, with no message @smoke", { tag: ["@A2"] }, async ({ driver }) => {
    await driver.openSite();
    const before = await driver.readSeminarList();
    await driver.startSignIn();
    await driver.submitSignIn(anna.email, anna.password);
    const after = await driver.readSeminarList();
    expect(after.heading).toBe(LIST);
    expect(after.blocks).toEqual(before.blocks);
    expect((await driver.readPage()).userBox).toBe(signedInAs(anna.name));
  });

  test("spaces around the email address and its letter case are ignored", { tag: ["@A2"] }, async ({ driver }) => {
    await driver.openSite();
    await driver.startSignIn();
    await driver.submitSignIn(`  ${anna.email.replace("anna.berg", "Anna.Berg").replace("example.org", "Example.ORG")} `, anna.password);
    const page = await driver.readPage();
    expect(page.heading).toBe(LIST);
    expect(page.userBox).toBe(signedInAs(anna.name));
  });

  test("the password must match as typed: another letter case or added spaces fail", { tag: ["@A2"] }, async ({ driver }) => {
    await driver.openSite();
    await driver.startSignIn();
    for (const wrong of [marek.password.toUpperCase(), ` ${marek.password}`, `${marek.password} `]) {
      await driver.submitSignIn(marek.email, wrong);
      const page = await driver.readPage();
      expect(page.heading).toBe("Sign in");
      expect(page.blocks).toContain(FAILED);
      expect(page.userBox).toBe("Sign in");
    }
    // Three wrong passwords so far; signing in clears them for the next test.
    await driver.submitSignIn(marek.email, marek.password);
    expect((await driver.readPage()).userBox).toBe(signedInAs(marek.name));
  });

  test("a sign-in form submitted from another site's page signs the person in (B-06 pinned) @legacy-only", async ({ driver }) => {
    await driver.openSite();
    await driver.startSignIn();
    await driver.sendFormFromAnotherSite({ "Email address": anna.email, Password: anna.password });
    await driver.openSite();
    expect((await driver.readPage()).userBox).toBe(signedInAs(anna.name));
  });

  test("a sign-in form submitted from another site's page signs nobody in @new-only", { tag: ["@A8", "@QR-24"] }, async ({ driver }) => {
    await driver.openSite();
    await driver.startSignIn();
    await driver.sendFormFromAnotherSite({ "Email address": anna.email, Password: anna.password });
    await driver.openSite();
    expect((await driver.readPage()).userBox).toBe("Sign in");
  });
});

test.describe("[S-01.01.02] One message for every failed sign-in", { tag: ["@A2"] }, () => {
  test("an email address that belongs to no account gets the one message and the form again, not signed in", async ({ driver }) => {
    await driver.openSite();
    await driver.startSignIn();
    await driver.submitSignIn(unknownEmail(), "anything");
    const page = await driver.readPage();
    expect(page.heading).toBe("Sign in");
    expect(page.blocks).toEqual([FAILED, HELP]);
    expect(page.userBox).toBe("Sign in");
  });

  test("a wrong password gets the same page as an email address that belongs to no account", async ({ driver }) => {
    await driver.openSite();
    await driver.startSignIn();
    await driver.submitSignIn(marek.email, "not-his-password");
    const wrongPassword = await driver.readPage();
    await driver.submitSignIn(unknownEmail(), "not-his-password");
    const unknown = await driver.readPage();
    const withoutEmail = (p: typeof unknown) => ({ ...p, fields: p.fields.map((f) => ({ ...f, value: f.label === "Email address" ? "" : f.value })) });
    expect(withoutEmail(wrongPassword)).toEqual(withoutEmail(unknown));
    expect(wrongPassword.blocks).toEqual([FAILED, HELP]);
    // One wrong password; signing in clears it.
    await driver.submitSignIn(marek.email, marek.password);
    expect((await driver.readPage()).userBox).toBe(signedInAs(marek.name));
  });

  test("empty fields get the one message", async ({ driver }) => {
    await driver.openSite();
    await driver.startSignIn();
    await driver.submitSignIn("", "");
    const page = await driver.readPage();
    expect(page.heading).toBe("Sign in");
    expect(page.blocks).toEqual([FAILED, HELP]);
    expect(page.userBox).toBe("Sign in");
  });

  test("after a failure the email address is offered again trimmed and lower-cased, and the password is empty", async ({ driver }) => {
    const email = unknownEmail();
    await driver.openSite();
    await driver.startSignIn();
    await driver.submitSignIn(`  ${email.toUpperCase()} `, "anything");
    const page = await driver.readPage();
    expect(page.blocks).toContain(FAILED);
    expect(page.fields).toEqual([
      { label: "Email address", kind: "text", value: email },
      { label: "Password", kind: "password", value: "" },
    ]);
  });
});

test.describe("[S-01.01.03] Go on to the page that asked for sign-in", { tag: ["@A7"] }, () => {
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

test.describe("[S-01.01.04] An account is locked for 15 minutes after five wrong passwords", { tag: ["@A3"] }, () => {
  test("four wrong passwords followed by the right one sign in", async ({ driver }) => {
    await driver.openSite();
    await driver.startSignIn();
    for (let i = 0; i < 4; i++) {
      await driver.submitSignIn(marek.email, `wrong-${i}`);
      expect((await driver.readPage()).blocks).toContain(FAILED);
    }
    await driver.submitSignIn(marek.email, marek.password);
    const page = await driver.readPage();
    expect(page.heading).toBe(LIST);
    expect(page.userBox).toBe(signedInAs(marek.name));
  });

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

test.describe("[S-01.01.05] Wrong passwords keep counting until a successful sign-in", { tag: ["@A3"] }, () => {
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

test.describe("[S-01.01.06] Attempts are limited only per existing account", () => {
  test("a dozen failed attempts from one browser with addresses of no account each get the one message, and the browser can still sign in", async ({ driver }) => {
    await driver.openSite();
    await driver.startSignIn();
    for (let i = 0; i < 12; i++) {
      await driver.submitSignIn(unknownEmail(), "anything");
      expect((await driver.readPage()).blocks).toEqual([FAILED, HELP]);
    }
    await driver.submitSignIn(anna.email, anna.password);
    const page = await driver.readPage();
    expect(page.heading).toBe(LIST);
    expect(page.userBox).toBe(signedInAs(anna.name));
  });
});

test.describe("[S-01.01.07] Inactive accounts sign in like active ones", { tag: ["@A2"] }, () => {
  test("an account marked inactive signs in and is shown as signed in", async ({ driver }) => {
    await driver.signInAs(ruth);
    const page = await driver.readPage();
    expect(page.heading).toBe(LIST);
    expect(page.userBox).toBe(signedInAs(ruth.name));
  });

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

test.describe("[S-01.01.08] Signing in while already signed in", () => {
  test("the sign-in form is offered to a signed-in person, and the page still shows who is signed in", async ({ driver }) => {
    await driver.signInAs(anna);
    await driver.openSignInWithDestination("/");
    const page = await driver.readPage();
    expect(page.heading).toBe("Sign in");
    expect(page.buttons).toEqual(["Sign in"]);
    expect(page.userBox).toBe(signedInAs(anna.name));
  });

  test("signing in as another account replaces the current one, with no need to sign out", async ({ driver }) => {
    await driver.signInAs(anna);
    await driver.openSignInWithDestination("/");
    await driver.submitSignIn(ruth.email, ruth.password);
    const page = await driver.readPage();
    expect(page.heading).toBe(LIST);
    expect(page.userBox).toBe(signedInAs(ruth.name));
  });

  test("a failed attempt while signed in leaves the sign-in as it was", { tag: ["@A2"] }, async ({ driver }) => {
    await driver.signInAs(anna);
    await driver.openSignInWithDestination("/");
    await driver.submitSignIn(unknownEmail(), "anything");
    const page = await driver.readPage();
    expect(page.blocks).toContain(FAILED);
    expect(page.userBox).toBe(signedInAs(anna.name));
    await driver.openSite();
    expect((await driver.readPage()).userBox).toBe(signedInAs(anna.name));
  });
});

test.describe("[S-01.01.09] Help for a forgotten password", () => {
  test("the sign-in page says whom to email, and offers no link to reset a password or create an account", async ({ driver }) => {
    await driver.openSite();
    await driver.startSignIn();
    const page = await driver.readPage();
    expect(page.blocks).toContain(HELP);
    expect(page.links).toEqual([]);
  });
});

test.describe("[S-01.01.10] The sign-in form", () => {
  test("is headed Sign in and asks for an email address and a hidden password @smoke", { tag: ["@A25", "@QR-12"] }, async ({ driver }) => {
    await driver.openSite();
    await driver.startSignIn();
    const page = await driver.readPage();
    expect(page.heading).toBe("Sign in");
    expect(page.fields.map(({ label, kind }) => ({ label, kind }))).toEqual([
      { label: "Email address", kind: "text" },
      { label: "Password", kind: "password" },
    ]);
  });

  test("opened afresh, the form is empty, with one Sign in button and the help line under it", async ({ driver }) => {
    await driver.openSite();
    await driver.startSignIn();
    const page = await driver.readPage();
    expect(page.fields).toEqual([
      { label: "Email address", kind: "text", value: "" },
      { label: "Password", kind: "password", value: "" },
    ]);
    expect(page.buttons).toEqual(["Sign in"]);
    expect(page.blocks).toEqual([HELP]);
  });

  test("text that is not an email address is accepted by the form and answered with the one message", { tag: ["@A2"] }, async ({ driver }) => {
    await driver.openSite();
    await driver.startSignIn();
    await driver.submitSignIn("not an email address", "anything");
    const page = await driver.readPage();
    expect(page.heading).toBe("Sign in");
    expect(page.blocks).toEqual([FAILED, HELP]);
    expect(page.fields[0]).toEqual({ label: "Email address", kind: "text", value: "not an email address" });
  });

  test("opening the sign-in page changes nothing: a signed-in person stays signed in", async ({ driver }) => {
    await driver.signInAs(anna);
    await driver.openSignInWithDestination("/");
    await driver.openSite();
    const page = await driver.readPage();
    expect(page.heading).toBe(LIST);
    expect(page.userBox).toBe(signedInAs(anna.name));
  });

  test("an old bookmark of the sign-in page /login.php shows the sign-in form, and signing in there goes to the list", { tag: ["@A38", "@A25"] }, async ({ driver }) => {
    await driver.openOldBookmark("/login.php");
    const page = await driver.readPage();
    expect(page.heading).toBe("Sign in");
    expect(page.fields).toEqual([
      { label: "Email address", kind: "text", value: "" },
      { label: "Password", kind: "password", value: "" },
    ]);
    expect(page.buttons).toEqual(["Sign in"]);
    expect(page.blocks).toEqual([HELP]);
    await driver.submitSignIn(anna.email, anna.password);
    const after = await driver.readPage();
    expect(after.heading).toBe(LIST);
    expect(after.userBox).toBe(signedInAs(anna.name));
  });
});

test.describe("[S-01.01.11] The destination after sign-in is not checked", () => {
  test("a destination on another site is followed as given (B-01 pinned) @legacy-only", async ({ driver }) => {
    const elsewhere = driver.addressOnAnotherSite();
    await driver.openSignInWithDestination(elsewhere);
    await driver.submitSignIn(anna.email, anna.password);
    expect(await driver.readAddress()).toBe(elsewhere);
  });

  test("a destination on another site written without its scheme is followed as given (B-01 pinned) @legacy-only", async ({ driver }) => {
    const elsewhere = driver.addressOnAnotherSite();
    await driver.openSignInWithDestination(elsewhere.replace(/^https?:/, ""));
    await driver.submitSignIn(anna.email, anna.password);
    expect(await driver.readAddress()).toBe(elsewhere);
  });

  test("a destination on another site, with or without its scheme or with a space before it, leads to the seminar list instead @new-only", { tag: ["@A7"] }, async ({ driver }) => {
    const elsewhere = driver.addressOnAnotherSite();
    const schemeless = elsewhere.replace(/^https?:/, "");
    for (const destination of [elsewhere, schemeless, ` ${schemeless}`]) {
      await driver.openSignInWithDestination(destination);
      await driver.submitSignIn(anna.email, anna.password);
      const page = await driver.readPage();
      expect(page.heading).toBe(LIST);
      expect(page.userBox).toBe(signedInAs(anna.name));
    }
  });

  test("a destination containing a line break leaves the person signed in, on an empty page (B-02 pinned) @legacy-only", async ({ driver }) => {
    await driver.openSignInWithDestination("/\nX: y");
    await driver.submitSignIn(anna.email, anna.password);
    const page = await driver.readPage();
    expect({ title: page.title, heading: page.heading, blocks: page.blocks, userBox: page.userBox, footer: page.footer })
      .toEqual({ title: "", heading: "", blocks: [], userBox: "", footer: "" });
    await driver.openSite();
    expect((await driver.readPage()).userBox).toBe(signedInAs(anna.name));
  });

  test("a destination containing a line break leads to the seminar list, signed in @new-only", { tag: ["@A7"] }, async ({ driver }) => {
    await driver.openSignInWithDestination("/\nX: y");
    await driver.submitSignIn(anna.email, anna.password);
    const page = await driver.readPage();
    expect(page.heading).toBe(LIST);
    expect(page.userBox).toBe(signedInAs(anna.name));
  });

  test("an empty destination leaves the person signed in, on an empty page", { tag: ["@A7"] }, async ({ driver }) => {
    await driver.openSignInWithDestination("");
    await driver.submitSignIn(anna.email, anna.password);
    const page = await driver.readPage();
    expect({ title: page.title, heading: page.heading, blocks: page.blocks, userBox: page.userBox, footer: page.footer })
      .toEqual({ title: "", heading: "", blocks: [], userBox: "", footer: "" });
    await driver.openSite();
    expect((await driver.readPage()).userBox).toBe(signedInAs(anna.name));
  });

  test("a destination sent as a list in the sign-in address is not carried by the form: the person is left signed in, on an empty page", { tag: ["@A7"] }, async ({ driver }) => {
    await driver.openSignInWithDestinationList("/");
    await driver.submitSignIn(anna.email, anna.password);
    const page = await driver.readPage();
    expect({ title: page.title, heading: page.heading, blocks: page.blocks, userBox: page.userBox, footer: page.footer })
      .toEqual({ title: "", heading: "", blocks: [], userBox: "", footer: "" });
    await driver.openSite();
    expect((await driver.readPage()).userBox).toBe(signedInAs(anna.name));
  });

  test("a destination from a cookie named next takes precedence over the one the form carries", { tag: ["@A7"] }, async ({ driver }) => {
    await driver.anotherSiteLeavesDestinationCookie("/");
    await driver.openSite();
    await driver.chooseSeminar(copyright.title);
    await driver.submitSignIn(anna.email, anna.password);
    const page = await driver.readPage();
    expect(page.heading).toBe(LIST);
    expect(page.userBox).toBe(signedInAs(anna.name));
  });
});
