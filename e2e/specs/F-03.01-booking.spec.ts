import { test, expect, uniq, accountsFor, SEMINARS, longDate, signedInAs, cancelLinkIn, placesShownFor, cancelBookingsMailedAfter } from "../fixtures";
import type { Seminar, Driver, Account, MailMark } from "../fixtures";

// F-03.01 Booking form and rules. Accounts: Helen (a seeded place on Statistics Refresher), Fiona (no place on an open
// seminar), Ruth (marked inactive; shared with F-01.01, which only signs in with her), Anna (a seeded place on Ethics
// in Fieldwork; shared with F-01.01, only signed in with and refused). Every booking a test makes is cancelled again
// through its own mailed link before the test ends, so the places shown stay as seeded. Ethics in Fieldwork is seeded
// full (4 places, 4 bookings): legacy still takes one more booking there (B-09), the new application refuses at the
// capacity (D-23).
const { helen, fiona, ruth, anna } = accountsFor["F-03.01"];

const { copyright, ethics, statistics, dataManagement, openAccess, grantProposals, spreadsheets } = SEMINARS;

/** The line under the heading of a seminar's booking page: 'Monday 14 December 2026 at 15:00, Library Seminar Room'. */
const line = (seminar: Seminar) => `${longDate(seminar.day)} at ${seminar.time}, ${seminar.room}`;

const BACK = "Back to the list";
const CLOSES = "Sign-up closes at 17:00 the day before.";
const CLOSED = "Sign-up for this seminar has closed.";
const DUPLICATE = "You already have a place on this seminar.";
const FULL = "Sorry, this seminar is full.";
const booked = (email: string) => `Thank you, your place is booked. A confirmation has been sent to ${email}.`;

/** The cancel links of every confirmation mail this account received after the mark. */
async function linksSince(driver: Driver, account: Account, since: MailMark): Promise<string[]> {
  return (await driver.readMailsTo(account.email, since)).map(cancelLinkIn);
}

test.describe("[S-03.01.01] Booking needs a signed-in member of staff", () => {
  test("a visitor who opens a booking page is asked to sign in first, also for an unknown or non-numeric seminar number", { tag: ["@A1"] }, async ({ driver }) => {
    for (const number of ["7", "999", "abc"]) {
      await driver.openBookingPageByNumber(number);
      const page = await driver.readPage();
      expect(page.heading, `seminar number ${number}`).toBe("Sign in");
      expect(page.fields.map((f) => f.label)).toEqual(["Email address", "Password"]);
    }
  });

  test("after signing in from there, the visitor is back on the booking page asked for", { tag: ["@A1"] }, async ({ driver }) => {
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

  test("an account marked inactive can book", async ({ driver }) => {
    const since = await driver.markMailbox();
    try {
      await driver.signInAs(ruth);
      await driver.chooseSeminar(copyright.title);
      await driver.submitBooking(uniq("e03"));
      expect((await driver.readPage()).blocks).toContain(booked(ruth.email));
      expect(await linksSince(driver, ruth, since)).toHaveLength(1);
    } finally {
      await cancelBookingsMailedAfter(driver, [ruth], since);
    }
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

  test("an old bookmark of a booking page /signup.php?id= asks a visitor to sign in, then shows that seminar's booking page", { tag: ["@A38", "@A1"] }, async ({ driver }) => {
    await driver.openOldBookmark(`/signup.php?id=${copyright.number}`);
    expect((await driver.readPage()).heading).toBe("Sign in");
    await driver.submitSignIn(fiona.email, fiona.password);
    const page = await driver.readPage();
    expect(page.heading).toBe(copyright.title);
    expect(page.blocks).toEqual([line(copyright), copyright.description, `Name: ${fiona.name}`, CLOSES]);
    expect(page.buttons).toEqual(["Sign up"]);
    expect(page.userBox).toBe(signedInAs(fiona.name));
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

  test("the details stay on the page when it is closed, after a refusal and after booking", async ({ driver }) => {
    const since = await driver.markMailbox();
    try {
      await driver.signInAs(helen);
      await driver.chooseSeminar(dataManagement.title);
      let page = await driver.readPage();
      expect(page.heading).toBe(dataManagement.title);
      expect(page.blocks.slice(0, 2)).toEqual([line(dataManagement), dataManagement.description]);

      await driver.openSite();
      await driver.chooseSeminar(statistics.title);
      await driver.submitBooking(uniq("e03"));
      page = await driver.readPage();
      expect(page.heading).toBe(statistics.title);
      expect(page.blocks.slice(0, 3)).toEqual([line(statistics), statistics.description, DUPLICATE]);

      await driver.openSite();
      await driver.chooseSeminar(copyright.title);
      await driver.submitBooking(uniq("e03"));
      page = await driver.readPage();
      expect(page.heading).toBe(copyright.title);
      expect(page.blocks).toEqual([line(copyright), copyright.description, booked(helen.email), BACK]);
    } finally {
      await cancelBookingsMailedAfter(driver, [helen], since);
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

  test("opening the booking page books nothing", async ({ driver }) => {
    const since = await driver.markMailbox();
    try {
      await driver.signInAs(fiona);
      const before = await placesShownFor(driver, copyright.title);
      await driver.chooseSeminar(copyright.title);
      await driver.openSite();
      await driver.chooseSeminar(copyright.title);
      expect(await placesShownFor(driver, copyright.title)).toBe(before);
      expect(await driver.readMailsTo(fiona.email, since)).toEqual([]);
      await driver.chooseSeminar(copyright.title);
      await driver.submitBooking(uniq("e03"));
      expect((await driver.readPage()).blocks).toContain(booked(fiona.email));
    } finally {
      await cancelBookingsMailedAfter(driver, [fiona], since);
    }
  });

  // B-16 (A8, legacy-bug): legacy's form carries no protection against a submission from another site.
  test("a booking form sent from another site while the member is signed in books a place @legacy-only", async ({ driver }) => {
    const since = await driver.markMailbox();
    try {
      await driver.signInAs(fiona);
      await driver.chooseSeminar(copyright.title);
      await driver.sendFormFromAnotherSite({ "Dietary needs (optional)": uniq("e03") });
      expect((await driver.readPage()).blocks).toContain(booked(fiona.email));
      expect(await linksSince(driver, fiona, since)).toHaveLength(1);
    } finally {
      await cancelBookingsMailedAfter(driver, [fiona], since);
    }
  });

  test("a booking form sent from another site while the member is signed in books nothing @new-only", { tag: ["@A8", "@QR-24"] }, async ({ driver }) => {
    const since = await driver.markMailbox();
    try {
      await driver.signInAs(fiona);
      await driver.chooseSeminar(copyright.title);
      await driver.sendFormFromAnotherSite({ "Dietary needs (optional)": uniq("e03") });
      expect((await driver.readPage()).blocks).not.toContain(booked(fiona.email));
      expect(await driver.readMailsTo(fiona.email, since)).toEqual([]);
      // Nothing was booked: the member's own booking is accepted, not refused as a second place.
      await driver.openSite();
      await driver.chooseSeminar(copyright.title);
      await driver.submitBooking(uniq("e03"));
      expect((await driver.readPage()).blocks).toContain(booked(fiona.email));
    } finally {
      await cancelBookingsMailedAfter(driver, [fiona], since);
    }
  });
});

test.describe("[S-03.01.05] Booking closes at 17:00 the day before", { tag: ["@A10", "@A26"] }, () => {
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

test.describe("[S-03.01.07] Dietary needs are kept with the booking", () => {
  test("a booking with an empty note is accepted", async ({ driver }) => {
    const since = await driver.markMailbox();
    try {
      await driver.signInAs(fiona);
      await driver.chooseSeminar(copyright.title);
      await driver.submitBooking("");
      expect((await driver.readPage()).blocks).toContain(booked(fiona.email));
    } finally {
      await cancelBookingsMailedAfter(driver, [fiona], since);
    }
  });

  test("a note longer than 200 characters is accepted without any message", async ({ driver }) => {
    const since = await driver.markMailbox();
    try {
      await driver.signInAs(fiona);
      await driver.chooseSeminar(copyright.title);
      await driver.submitBooking(`${uniq("e03")} ${"no shellfish ".repeat(25)}`);
      const page = await driver.readPage();
      expect(page.blocks).toEqual([line(copyright), copyright.description, booked(fiona.email), BACK]);
    } finally {
      await cancelBookingsMailedAfter(driver, [fiona], since);
    }
  });

  test("the note is shown nowhere: not on the confirmation, in the mail, on the cancel page or on the list", async ({ driver }) => {
    const since = await driver.markMailbox();
    const note = uniq("e03");
    try {
      await driver.signInAs(fiona);
      await driver.chooseSeminar(copyright.title);
      await driver.submitBooking(note);
      expect(JSON.stringify(await driver.readPage())).not.toContain(note);
      const mails = await driver.readMailsTo(fiona.email, since);
      expect(mails).toHaveLength(1);
      const [mail] = mails;
      expect(mail!.body).not.toContain(note);
      await driver.openAddress(cancelLinkIn(mail!));
      expect(JSON.stringify(await driver.readPage())).not.toContain(note);
      await driver.openSite();
      expect(JSON.stringify(await driver.readSeminarList())).not.toContain(note);
    } finally {
      await cancelBookingsMailedAfter(driver, [fiona], since);
    }
  });
});

test.describe("[S-03.01.08] One active place per person", { tag: ["@A10"] }, () => {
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

  test("after cancelling, the member can book the same seminar again", async ({ driver }) => {
    const since = await driver.markMailbox();
    try {
      await driver.signInAs(fiona);
      await driver.chooseSeminar(copyright.title);
      await driver.submitBooking(uniq("e03"));
      await cancelBookingsMailedAfter(driver, [fiona], since);
      await driver.openSite();
      await driver.chooseSeminar(copyright.title);
      await driver.submitBooking(uniq("e03"));
      expect((await driver.readPage()).blocks).toContain(booked(fiona.email));
      expect(await linksSince(driver, fiona, since)).toHaveLength(2);
    } finally {
      await cancelBookingsMailedAfter(driver, [fiona], since);
    }
  });

  test("on a full seminar, a member who has a place gets the duplicate message, not the full one", async ({ driver }) => {
    const since = await driver.markMailbox();
    try {
      await driver.signInAs(anna);
      expect(await placesShownFor(driver, ethics.title)).toBe("Full");
      await driver.chooseSeminar(ethics.title);
      await driver.submitBooking(uniq("ansE-e03"));
      const page = await driver.readPage();
      expect(page.blocks).toEqual([line(ethics), ethics.description, DUPLICATE, "Name: Anna Berg", CLOSES]);
      expect(await driver.readMailsTo(anna.email, since)).toEqual([]);
    } finally {
      // Should the refusal ever fail, the booking it made is cancelled through its own mailed link.
      await cancelBookingsMailedAfter(driver, [anna], since);
    }
  });

  test("on a seminar past its capacity, a member who has a place gets the duplicate message, not the full one (B-09 pinned) @legacy-only", async ({ driver }) => {
    const since = await driver.markMailbox();
    try {
      await driver.signInAs(helen);
      await driver.chooseSeminar(ethics.title);
      await driver.submitBooking(uniq("e03"));
      expect((await driver.readPage()).blocks).toContain(booked(helen.email));
      // Ethics in Fieldwork now has more bookings than places.
      await driver.openSite();
      await driver.chooseSeminar(ethics.title);
      await driver.submitBooking(uniq("e03"));
      const page = await driver.readPage();
      expect(page.blocks).toContain(DUPLICATE);
      expect(page.blocks).not.toContain(FULL);
    } finally {
      await cancelBookingsMailedAfter(driver, [helen], since);
    }
  });

  // Reloading a confirmation once the page has loaded: legacy sends the booking form again; the new application asks
  // for the list instead (D-17, approved by the owner on #197). Neither books a second place.
  test("reloading the confirmation sends the booking again: the duplicate message, and nothing more is booked (D-17 pinned) @legacy-only", async ({ driver }) => {
    const since = await driver.markMailbox();
    try {
      await driver.signInAs(fiona);
      await driver.chooseSeminar(copyright.title);
      await driver.submitBooking(uniq("e03"));
      expect((await driver.readPage()).blocks).toContain(booked(fiona.email));
      await driver.reloadPage();
      const page = await driver.readPage();
      expect(page.heading).toBe(copyright.title);
      expect(page.blocks).toContain(DUPLICATE);
      expect(await linksSince(driver, fiona, since)).toHaveLength(1);
    } finally {
      await cancelBookingsMailedAfter(driver, [fiona], since);
    }
  });

  test("reloading the confirmation shows the seminar list, and nothing more is booked @new-only", { tag: ["@A25", "@A31"] }, async ({ driver }) => {
    const since = await driver.markMailbox();
    try {
      await driver.signInAs(fiona);
      const before = await placesShownFor(driver, copyright.title);
      await driver.chooseSeminar(copyright.title);
      await driver.submitBooking(uniq("e03"));
      expect((await driver.readPage()).blocks).toContain(booked(fiona.email));
      await driver.reloadPage();
      expect((await driver.readSeminarList()).heading).toBe("Upcoming seminars");
      expect(await placesShownFor(driver, copyright.title)).toBe(`${Number.parseInt(before, 10) - 1} left`);
      expect(await linksSince(driver, fiona, since)).toHaveLength(1);
    } finally {
      await cancelBookingsMailedAfter(driver, [fiona], since);
    }
  });
});

test.describe("[S-03.01.09] Refusal when the seminar is full", { tag: ["@A10"] }, () => {
  test("a seminar the list shows as Full still takes one more booking, and the next one is refused (B-09 pinned) @legacy-only", async ({ driver }) => {
    const helenSince = await driver.markMailbox();
    try {
      await driver.signInAs(helen);
      expect(await placesShownFor(driver, ethics.title)).toBe("Full");
      await driver.chooseSeminar(ethics.title);
      await driver.submitBooking(uniq("e03"));
      expect((await driver.readPage()).blocks).toContain(booked(helen.email));

      await driver.signOut();
      await driver.signInAs(fiona);
      await driver.chooseSeminar(ethics.title);
      await driver.submitBooking(uniq("e03"));
      const page = await driver.readPage();
      expect(page.blocks).toEqual([line(ethics), ethics.description, FULL, "Name: Fiona Grant", CLOSES]);
      expect(page.buttons).toEqual(["Sign up"]);
    } finally {
      await cancelBookingsMailedAfter(driver, [helen], helenSince);
    }
  });

  test("a seminar the list shows as Full refuses a booking with the full message, shows the form again and sends no mail @new-only", async ({ driver }) => {
    const since = await driver.markMailbox();
    try {
      await driver.signInAs(fiona);
      expect(await placesShownFor(driver, ethics.title)).toBe("Full");
      await driver.chooseSeminar(ethics.title);
      await driver.submitBooking(uniq("ansE-e03"));
      const page = await driver.readPage();
      expect(page.blocks).toEqual([line(ethics), ethics.description, FULL, "Name: Fiona Grant", CLOSES]);
      expect(page.buttons).toEqual(["Sign up"]);
      expect(await driver.readMailsTo(fiona.email, since)).toEqual([]);
      expect(await placesShownFor(driver, ethics.title)).toBe("Full");
    } finally {
      await cancelBookingsMailedAfter(driver, [fiona], since);
    }
  });

  test("cancelled bookings do not count: once a place is cancelled, the member refused past the capacity can book (B-09 pinned) @legacy-only", async ({ driver }) => {
    const since = await driver.markMailbox();
    try {
      await driver.signInAs(helen);
      await driver.chooseSeminar(ethics.title);
      await driver.submitBooking(uniq("e03"));
      await driver.signOut();
      await driver.signInAs(fiona);
      await driver.chooseSeminar(ethics.title);
      await driver.submitBooking(uniq("e03"));
      expect((await driver.readPage()).blocks).toContain(FULL);

      await cancelBookingsMailedAfter(driver, [helen], since);
      await driver.openSite();
      await driver.chooseSeminar(ethics.title);
      await driver.submitBooking(uniq("e03"));
      expect((await driver.readPage()).blocks).toContain(booked(fiona.email));
    } finally {
      await cancelBookingsMailedAfter(driver, [helen, fiona], since);
    }
  });
});

test.describe("[S-03.01.10] Waiting-list setting", { tag: ["@A10"] }, () => {
  test("with the waiting list off, a full seminar refuses with the full message and nothing else happens", async ({ driver }) => {
    const since = await driver.markMailbox();
    try {
      // Helen's booking takes legacy's one place past the capacity (B-09); the new application already refuses it (D-23).
      await driver.signInAs(helen);
      await driver.chooseSeminar(ethics.title);
      await driver.submitBooking(uniq("e03"));
      await driver.signOut();
      await driver.signInAs(fiona);
      await driver.chooseSeminar(ethics.title);
      await driver.submitBooking(uniq("e03"));
      const page = await driver.readPage();
      expect(page.blocks).toContain(FULL);
      expect(page.blocks.join(" ")).not.toContain("waiting list");
      expect(await driver.readMailsTo(fiona.email, since)).toEqual([]);
    } finally {
      await cancelBookingsMailedAfter(driver, [helen], since);
    }
  });
});

test.describe("[S-03.01.11] Place booked", () => {
  test("the page says the place is booked and where the confirmation went, with a link back to the list and no form @smoke", { tag: ["@A25"] }, async ({ driver }) => {
    const since = await driver.markMailbox();
    try {
      await driver.signInAs(fiona);
      await driver.chooseSeminar(copyright.title);
      await driver.submitBooking(uniq("e03"));
      const page = await driver.readPage();
      expect(page.heading).toBe(copyright.title);
      expect(page.blocks).toEqual([line(copyright), copyright.description, booked(fiona.email), BACK]);
      expect(page.links).toEqual(["Back to the list"]);
      expect(page.fields).toEqual([]);
      expect(page.buttons).toEqual([]);
      expect(await linksSince(driver, fiona, since)).toHaveLength(1);
    } finally {
      await cancelBookingsMailedAfter(driver, [fiona], since);
    }
  });

  test("the booking is recorded for the member under their name and takes a place", async ({ driver }) => {
    const since = await driver.markMailbox();
    try {
      await driver.signInAs(fiona);
      const before = await placesShownFor(driver, copyright.title);
      await driver.chooseSeminar(copyright.title);
      await driver.submitBooking(uniq("e03"));
      expect(await placesShownFor(driver, copyright.title)).toBe(`${Number.parseInt(before, 10) - 1} left`);
      const [link] = await linksSince(driver, fiona, since);
      await driver.openAddress(link!);
      expect((await driver.readPage()).blocks[0]).toBe(`Cancel the place for Fiona Grant at ${copyright.title} on ${longDate(copyright.day)} at ${copyright.time}?`);
    } finally {
      await cancelBookingsMailedAfter(driver, [fiona], since);
    }
  });

  test("Back to the list after booking leads to the list", async ({ driver }) => {
    const since = await driver.markMailbox();
    try {
      await driver.signInAs(fiona);
      await driver.chooseSeminar(copyright.title);
      await driver.submitBooking(uniq("e03"));
      await driver.followLink("Back to the list");
      expect((await driver.readSeminarList()).heading).toBe("Upcoming seminars");
    } finally {
      await cancelBookingsMailedAfter(driver, [fiona], since);
    }
  });
});

test.describe("[S-03.01.13] Session lost while the booking form is open", { tag: ["@A1"] }, () => {
  test("a booking sent after the session was lost asks for sign-in, then shows the list, and books nothing", async ({ driver }) => {
    const since = await driver.markMailbox();
    try {
      await driver.signInAs(helen);
      await driver.chooseSeminar(copyright.title);
      await driver.loseSession();
      await driver.submitBooking(uniq("e03"));
      expect((await driver.readPage()).heading).toBe("Sign in");
      await driver.submitSignIn(helen.email, helen.password);
      const list = await driver.readSeminarList();
      expect(list.heading).toBe("Upcoming seminars");
      expect(list.rows.map((r) => r.title)).toContain(copyright.title);
      expect(await driver.readMailsTo(helen.email, since)).toEqual([]);
      // Nothing was booked: booking the seminar now is accepted, not refused as a second place.
      await driver.chooseSeminar(copyright.title);
      await driver.submitBooking(uniq("e03"));
      expect((await driver.readPage()).blocks).toContain(booked(helen.email));
    } finally {
      await cancelBookingsMailedAfter(driver, [helen], since);
    }
  });
});
