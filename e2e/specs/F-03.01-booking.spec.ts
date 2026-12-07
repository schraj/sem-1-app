import { test, expect, uniq, accountsFor, SEMINARS, longDate, signedInAs } from "../fixtures";
import type { Seminar } from "../fixtures";

// F-03.01 Booking form and rules. Accounts: Helen (a seeded place on Statistics Refresher), Fiona (no place on an open
// seminar). The tests here book nothing; those that book a place (and cancel it through its mailed link before they
// end) are in e2e/pending/ until the cancel page is built.
const { helen, fiona } = accountsFor["F-03.01"];

const { copyright, ethics, statistics, dataManagement, openAccess, grantProposals, spreadsheets } = SEMINARS;
/** The line under the heading of a seminar's booking page: 'Monday 14 December 2026 at 15:00, Library Seminar Room'. */
const line = (seminar: Seminar) => `${longDate(seminar.day)} at ${seminar.time}, ${seminar.room}`;

const BACK = "Back to the list";
const CLOSES = "Sign-up closes at 17:00 the day before.";
const CLOSED = "Sign-up for this seminar has closed.";
const DUPLICATE = "You already have a place on this seminar.";

test.describe("[S-03.01.01] Booking needs a signed-in member of staff", () => {
  test("a visitor who opens a booking page is asked to sign in first, also for an unknown or non-numeric seminar number", async ({ driver }) => {
    for (const number of ["7", "999", "abc"]) {
      await driver.openBookingPageByNumber(number);
      const page = await driver.readPage();
      expect(page.heading, `seminar number ${number}`).toBe("Sign in");
      expect(page.fields.map((f) => f.label)).toEqual(["Email address", "Password"]);
    }
  });

  test("after signing in from there, the visitor is back on the booking page asked for", async ({ driver }) => {
    await driver.openBookingPageByNumber("7");
    await driver.submitSignIn(helen.email, helen.password);
    const page = await driver.readPage();
    expect(page.userBox).toBe(signedInAs("Helen Cho"));
    expect(page.heading).toBe(copyright.title);
    expect(page.blocks[0]).toBe(line(copyright));
    expect(page.buttons).toEqual(["Sign up"]);
  });

  test("the form books for the signed-in member and has no field naming anyone else", async ({ driver }) => {
    await driver.signInAs(helen);
    await driver.chooseSeminar(copyright.title);
    const page = await driver.readPage();
    expect(page.blocks).toContain("Name: Helen Cho");
    expect(page.fields).toEqual([{ label: "Dietary needs (optional)", kind: "textarea", value: "" }]);
  });
});

test.describe("[S-03.01.02] Booking page for an unknown seminar", () => {
  test("an address with no seminar number, 0, text, or a number no seminar has leads to the list with no message", async ({ driver }) => {
    await driver.signInAs(helen);
    for (const number of ["", "0", "abc", "999"]) {
      await driver.openBookingPageByNumber(number);
      const list = await driver.readSeminarList();
      expect(list.heading, `seminar number "${number}"`).toBe("Upcoming seminars");
      expect(list.blocks, `seminar number "${number}"`).toEqual([]);
      expect(list.rows.map((r) => r.title)).toContain(copyright.title);
    }
  });

  test("a number is read by its leading digits: 8abc opens seminar 8", async ({ driver }) => {
    await driver.signInAs(helen);
    await driver.openBookingPageByNumber("8abc");
    const page = await driver.readPage();
    expect(page.heading).toBe(openAccess.title);
    expect(page.blocks[0]).toBe(line(openAccess));
  });

  test("a number with a fraction or an exponent is read as a whole number: 0.8e1 opens seminar 8, and 1e1 is ten, which names no seminar", async ({ driver }) => {
    await driver.signInAs(helen);
    await driver.openBookingPageByNumber("0.8e1");
    const page = await driver.readPage();
    expect(page.heading).toBe(openAccess.title);
    expect(page.blocks[0]).toBe(line(openAccess));
    await driver.openBookingPageByNumber("1e1");
    const list = await driver.readSeminarList();
    expect(list.heading).toBe("Upcoming seminars");
    expect(list.blocks).toEqual([]);
  });

  test("a past seminar is not unknown: its page says sign-up has closed", async ({ driver }) => {
    await driver.signInAs(helen);
    await driver.openBookingPageByNumber("2");
    const page = await driver.readPage();
    expect(page.heading).toBe(grantProposals.title);
    expect(page.blocks).toEqual([line(grantProposals), CLOSED, BACK]);
  });
});

test.describe("[S-03.01.03] Seminar details on the booking page", () => {
  test("the page shows the title, the date, time and room, and the description @smoke", async ({ driver }) => {
    await driver.signInAs(helen);
    await driver.chooseSeminar(copyright.title);
    const page = await driver.readPage();
    expect(page.heading).toBe(copyright.title);
    expect(page.blocks.slice(0, 2)).toEqual([line(copyright), copyright.description]);
  });

  test("a seminar without a description shows nothing in its place", async ({ driver }) => {
    await driver.signInAs(helen);
    await driver.chooseSeminar(openAccess.title);
    const page = await driver.readPage();
    expect(page.heading).toBe(openAccess.title);
    expect(page.blocks).toEqual([line(openAccess), "Name: Helen Cho", CLOSES]);
  });

  test("the page shows neither the places left nor that the member already has a place", async ({ driver }) => {
    await driver.signInAs(helen);
    // Helen has a place on Statistics Refresher (seeded); Ethics in Fieldwork is full.
    for (const seminar of [statistics, ethics]) {
      await driver.openSite();
      await driver.chooseSeminar(seminar.title);
      const page = await driver.readPage();
      expect(page.blocks, seminar.title).toEqual([line(seminar), seminar.description, "Name: Helen Cho", CLOSES]);
      expect(page.buttons).toEqual(["Sign up"]);
    }
  });
});

test.describe("[S-03.01.04] Booking form", () => {
  test("an open seminar's form shows the member's name, an empty dietary field, a Sign up button and when sign-up closes", async ({ driver }) => {
    await driver.signInAs(fiona);
    await driver.chooseSeminar(copyright.title);
    const page = await driver.readPage();
    expect(page.blocks).toEqual([line(copyright), copyright.description, "Name: Fiona Grant", CLOSES]);
    expect(page.fields).toEqual([{ label: "Dietary needs (optional)", kind: "textarea", value: "" }]);
    expect(page.buttons).toEqual(["Sign up"]);
  });

  test("the dietary field is empty again when the form is shown after a refusal", async ({ driver }) => {
    await driver.signInAs(helen);
    await driver.chooseSeminar(statistics.title);
    await driver.submitBooking(uniq("e03"));
    const page = await driver.readPage();
    expect(page.blocks).toContain(DUPLICATE);
    expect(page.fields).toEqual([{ label: "Dietary needs (optional)", kind: "textarea", value: "" }]);
  });
});

test.describe("[S-03.01.05] Booking closes at 17:00 the day before", () => {
  test("a seminar dated today is still listed with Sign up, and its page says sign-up has closed, with a link back and no form", async ({ driver }) => {
    await driver.signInAs(helen);
    await driver.chooseSeminar(dataManagement.title);
    const page = await driver.readPage();
    expect(page.heading).toBe(dataManagement.title);
    expect(page.blocks).toEqual([line(dataManagement), dataManagement.description, CLOSED, BACK]);
    expect(page.links).toEqual(["Back to the list"]);
    expect(page.fields).toEqual([]);
    expect(page.buttons).toEqual([]);
  });

  test("a past seminar's page says sign-up has closed too", async ({ driver }) => {
    await driver.signInAs(helen);
    await driver.openBookingPageByNumber("5");
    const page = await driver.readPage();
    expect(page.heading).toBe(spreadsheets.title);
    expect(page.blocks).toEqual([line(spreadsheets), CLOSED, BACK]);
    expect(page.links).toEqual(["Back to the list"]);
    expect(page.buttons).toEqual([]);
  });

  test("Back to the list on a closed seminar's page leads to the list", async ({ driver }) => {
    await driver.signInAs(helen);
    await driver.chooseSeminar(dataManagement.title);
    await driver.followLink("Back to the list");
    expect((await driver.readSeminarList()).heading).toBe("Upcoming seminars");
  });
});

test.describe("[S-03.01.08] One active place per person", () => {
  test("a booking for a seminar the member already has a place on is refused, and the form is shown again", async ({ driver }) => {
    const since = await driver.markMailbox();
    await driver.signInAs(helen);
    await driver.chooseSeminar(statistics.title);
    await driver.submitBooking(uniq("e03"));
    const page = await driver.readPage();
    expect(page.blocks).toEqual([line(statistics), statistics.description, DUPLICATE, "Name: Helen Cho", CLOSES]);
    expect(page.buttons).toEqual(["Sign up"]);
    expect(await driver.readMailsTo(helen.email, since)).toEqual([]);
  });
});
