import { test, expect, uniq, accountsFor } from "../fixtures";

// F-03.01 Booking form and rules. Accounts: Helen (a seeded place on Statistics Refresher), Fiona (no place on an open
// seminar), Ruth (marked inactive; shared with F-01.01, which only signs in with her). Every booking a test makes is
// cancelled again through its own mailed link before the test ends, so the places shown stay as seeded.
const { helen, fiona, ruth } = accountsFor["F-03.01"];

type Person = { email: string; password: string; name: string };
type Shown = { heading: string; blocks: string[]; links: string[]; buttons: string[]; fields: { label: string; kind: string; value: string }[] };
type Actor = {
  signInAs(account: Person): Promise<void>;
  chooseSeminar(title: string): Promise<void>;
  submitBooking(dietary: string): Promise<void>;
  openSite(): Promise<void>;
  openAddress(address: string): Promise<void>;
  confirmCancellation(): Promise<void>;
  readPage(): Promise<Shown>;
  readSeminarList(): Promise<{ rows: { title: string; places: string }[] }>;
  readMailsTo(email: string, since: Date): Promise<{ body: string; received: string; raw: string }[]>;
};

const OWN_ADDRESSES = [helen.email, fiona.email, ruth.email];
/**
 * A moment in the test from which its own mails are read. The mail reader also returns mails from up to a second
 * before the moment given, so the mails already there for this file's addresses are noted and left out.
 */
type Mark = { at: Date; seen: Set<string> };
const mailKey = (mail: { received: string; raw: string }) => `${mail.received}\n${mail.raw}`;
async function mark(driver: Actor): Promise<Mark> {
  const at = new Date();
  const seen = new Set<string>();
  for (const email of OWN_ADDRESSES) for (const mail of await driver.readMailsTo(email, at)) seen.add(mailKey(mail));
  return { at, seen };
}
/** The mails to this address since the mark, oldest first. */
async function mailsTo<M extends { received: string; raw: string }>(driver: { readMailsTo(email: string, since: Date): Promise<M[]> }, email: string, since: Mark): Promise<M[]> {
  return (await driver.readMailsTo(email, since.at)).filter((mail) => !since.seen.has(mailKey(mail)));
}

/** The seminar's date as the pages write it ('Monday 14 December 2026'), the given number of days from today in London. */
function longDate(daysFromToday: number): string {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", year: "numeric", month: "numeric", day: "numeric" }).formatToParts(new Date());
  const part = (type: string) => Number(parts.find((p) => p.type === type)!.value);
  const day = new Date(Date.UTC(part("year"), part("month") - 1, part("day") + daysFromToday));
  const name = (options: Intl.DateTimeFormatOptions) => day.toLocaleDateString("en-GB", { ...options, timeZone: "UTC" });
  return `${name({ weekday: "long" })} ${day.getUTCDate()} ${name({ month: "long" })} ${day.getUTCFullYear()}`;
}

// The seeded seminars this file uses (e2e/README.md).
const copyright = { title: "Copyright for Teaching", line: () => `${longDate(7)} at 15:00, Library Seminar Room`, description: "What you can and cannot put on the course pages." };
const ethics = { title: "Ethics in Fieldwork", line: () => `${longDate(7)} at 13:30, Arts Tower 4.12`, description: "Small group discussion. Please bring a case from your own work if you have one." };
const statistics = { title: "Statistics Refresher", line: () => `${longDate(14)} at 10:00, Maths Building 1.05`, description: "A gentle run through the basics for anyone who has to read or present figures." };
const dataManagement = { title: "Introduction to Research Data Management", line: () => `${longDate(0)} at 09:30, Library Seminar Room`, description: "Storing, sharing and archiving research data." };
const openAccess = { title: "Open Access Publishing", line: () => `${longDate(30)} at 11:00, Library Seminar Room` };

const BACK = "Back to the list";
const CLOSES = "Sign-up closes at 17:00 the day before.";
const CLOSED = "Sign-up for this seminar has closed.";
const DUPLICATE = "You already have a place on this seminar.";
const FULL = "Sorry, this seminar is full.";
const booked = (email: string) => `Thank you, your place is booked. A confirmation has been sent to ${email}.`;
const LINK_INTRO = "If you can no longer come, please cancel so that someone else can have the place:";

/** The cancel link of a confirmation mail: the line after the sentence that introduces it. */
function cancelLinkIn(mail: { body: string }): string {
  const lines = mail.body.split(/\r?\n/);
  const at = lines.indexOf(LINK_INTRO);
  const link = at < 0 ? undefined : lines[at + 1];
  if (!link) throw new Error("the confirmation mail has no cancel link");
  return link;
}

/** The cancel links of every confirmation mail this account received since the moment given. */
async function linksSince(driver: Actor, account: Person, since: Mark): Promise<string[]> {
  return (await mailsTo(driver, account.email, since)).map(cancelLinkIn);
}

/** Cancels each booking through its mailed link, where the link still offers to cancel it. */
async function cancelAll(driver: Actor, links: string[]) {
  for (const link of links) {
    await driver.openAddress(link);
    if ((await driver.readPage()).buttons.includes("Yes, cancel my place")) await driver.confirmCancellation();
  }
}

/** What the list shows in the Places column for this seminar. */
async function placesOf(driver: Actor, title: string): Promise<string> {
  await driver.openSite();
  const row = (await driver.readSeminarList()).rows.find((r) => r.title === title);
  if (!row) throw new Error(`the list shows no seminar ${title}`);
  return row.places;
}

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
    expect(page.userBox).toBe("Signed in as Helen Cho | Sign out");
    expect(page.heading).toBe(copyright.title);
    expect(page.blocks[0]).toBe(copyright.line());
    expect(page.buttons).toEqual(["Sign up"]);
  });

  test("an account marked inactive can book", async ({ driver }) => {
    const since = await mark(driver);
    try {
      await driver.signInAs(ruth);
      await driver.chooseSeminar(copyright.title);
      await driver.submitBooking(uniq("e03"));
      expect((await driver.readPage()).blocks).toContain(booked(ruth.email));
      expect(await linksSince(driver, ruth, since)).toHaveLength(1);
    } finally {
      await cancelAll(driver, await linksSince(driver, ruth, since));
    }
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
    expect(page.blocks[0]).toBe(openAccess.line());
  });

  test("a past seminar is not unknown: its page says sign-up has closed", async ({ driver }) => {
    await driver.signInAs(helen);
    await driver.openBookingPageByNumber("2");
    const page = await driver.readPage();
    expect(page.heading).toBe("Writing Grant Proposals");
    expect(page.blocks).toEqual([`${longDate(-14)} at 14:00, Library Seminar Room`, CLOSED, BACK]);
  });
});

test.describe("[S-03.01.03] Seminar details on the booking page", () => {
  test("the page shows the title, the date, time and room, and the description @smoke", async ({ driver }) => {
    await driver.signInAs(helen);
    await driver.chooseSeminar(copyright.title);
    const page = await driver.readPage();
    expect(page.heading).toBe(copyright.title);
    expect(page.blocks.slice(0, 2)).toEqual([copyright.line(), copyright.description]);
  });

  test("a seminar without a description shows nothing in its place", async ({ driver }) => {
    await driver.signInAs(helen);
    await driver.chooseSeminar(openAccess.title);
    const page = await driver.readPage();
    expect(page.heading).toBe(openAccess.title);
    expect(page.blocks).toEqual([openAccess.line(), "Name: Helen Cho", CLOSES]);
  });

  test("the page shows neither the places left nor that the member already has a place", async ({ driver }) => {
    await driver.signInAs(helen);
    // Helen has a place on Statistics Refresher (seeded); Ethics in Fieldwork is full.
    for (const seminar of [statistics, ethics]) {
      await driver.openSite();
      await driver.chooseSeminar(seminar.title);
      const page = await driver.readPage();
      expect(page.blocks, seminar.title).toEqual([seminar.line(), seminar.description, "Name: Helen Cho", CLOSES]);
      expect(page.buttons).toEqual(["Sign up"]);
    }
  });

  test("the details stay on the page when it is closed, after a refusal and after booking", async ({ driver }) => {
    const since = await mark(driver);
    try {
      await driver.signInAs(helen);
      await driver.chooseSeminar(dataManagement.title);
      let page = await driver.readPage();
      expect(page.heading).toBe(dataManagement.title);
      expect(page.blocks.slice(0, 2)).toEqual([dataManagement.line(), dataManagement.description]);

      await driver.openSite();
      await driver.chooseSeminar(statistics.title);
      await driver.submitBooking(uniq("e03"));
      page = await driver.readPage();
      expect(page.heading).toBe(statistics.title);
      expect(page.blocks.slice(0, 3)).toEqual([statistics.line(), statistics.description, DUPLICATE]);

      await driver.openSite();
      await driver.chooseSeminar(copyright.title);
      await driver.submitBooking(uniq("e03"));
      page = await driver.readPage();
      expect(page.heading).toBe(copyright.title);
      expect(page.blocks).toEqual([copyright.line(), copyright.description, booked(helen.email), BACK]);
    } finally {
      await cancelAll(driver, await linksSince(driver, helen, since));
    }
  });
});

test.describe("[S-03.01.04] Booking form", () => {
  test("an open seminar's form shows the member's name, an empty dietary field, a Sign up button and when sign-up closes", async ({ driver }) => {
    await driver.signInAs(fiona);
    await driver.chooseSeminar(copyright.title);
    const page = await driver.readPage();
    expect(page.blocks).toEqual([copyright.line(), copyright.description, "Name: Fiona Grant", CLOSES]);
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
    const since = await mark(driver);
    try {
      await driver.signInAs(fiona);
      const before = await placesOf(driver, copyright.title);
      await driver.chooseSeminar(copyright.title);
      await driver.openSite();
      await driver.chooseSeminar(copyright.title);
      expect(await placesOf(driver, copyright.title)).toBe(before);
      expect(await mailsTo(driver, fiona.email, since)).toEqual([]);
      await driver.chooseSeminar(copyright.title);
      await driver.submitBooking(uniq("e03"));
      expect((await driver.readPage()).blocks).toContain(booked(fiona.email));
    } finally {
      await cancelAll(driver, await linksSince(driver, fiona, since));
    }
  });

  // B-16 (A8, legacy-bug): legacy's form carries no protection against a submission from another site.
  test("a booking form sent from another site while the member is signed in books a place", async ({ driver }) => {
    const since = await mark(driver);
    try {
      await driver.signInAs(fiona);
      await driver.chooseSeminar(copyright.title);
      await driver.sendFormFromAnotherSite({ "Dietary needs (optional)": uniq("e03") });
      expect((await driver.readPage()).blocks).toContain(booked(fiona.email));
      expect(await linksSince(driver, fiona, since)).toHaveLength(1);
    } finally {
      await cancelAll(driver, await linksSince(driver, fiona, since));
    }
  });

  test("a booking form sent from another site while the member is signed in books nothing @new-only", async ({ driver }) => {
    const since = await mark(driver);
    try {
      await driver.signInAs(fiona);
      await driver.chooseSeminar(copyright.title);
      await driver.sendFormFromAnotherSite({ "Dietary needs (optional)": uniq("e03") });
      expect((await driver.readPage()).blocks).not.toContain(booked(fiona.email));
      expect(await mailsTo(driver, fiona.email, since)).toEqual([]);
      // Nothing was booked: the member's own booking is accepted, not refused as a second place.
      await driver.openSite();
      await driver.chooseSeminar(copyright.title);
      await driver.submitBooking(uniq("e03"));
      expect((await driver.readPage()).blocks).toContain(booked(fiona.email));
    } finally {
      await cancelAll(driver, await linksSince(driver, fiona, since));
    }
  });
});

test.describe("[S-03.01.05] Booking closes at 17:00 the day before", () => {
  test("a seminar dated today is still listed with Sign up, and its page says sign-up has closed, with a link back and no form", async ({ driver }) => {
    await driver.signInAs(helen);
    await driver.chooseSeminar(dataManagement.title);
    const page = await driver.readPage();
    expect(page.heading).toBe(dataManagement.title);
    expect(page.blocks).toEqual([dataManagement.line(), dataManagement.description, CLOSED, BACK]);
    expect(page.links).toEqual(["Back to the list"]);
    expect(page.fields).toEqual([]);
    expect(page.buttons).toEqual([]);
  });

  test("a past seminar's page says sign-up has closed too", async ({ driver }) => {
    await driver.signInAs(helen);
    await driver.openBookingPageByNumber("5");
    const page = await driver.readPage();
    expect(page.heading).toBe("Spreadsheet Basics");
    expect(page.blocks).toEqual([`${longDate(-2)} at 10:00, IT Training Room`, CLOSED, BACK]);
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
    const since = await mark(driver);
    try {
      await driver.signInAs(fiona);
      await driver.chooseSeminar(copyright.title);
      await driver.submitBooking("");
      expect((await driver.readPage()).blocks).toContain(booked(fiona.email));
    } finally {
      await cancelAll(driver, await linksSince(driver, fiona, since));
    }
  });

  test("a note longer than 200 characters is accepted without any message", async ({ driver }) => {
    const since = await mark(driver);
    try {
      await driver.signInAs(fiona);
      await driver.chooseSeminar(copyright.title);
      await driver.submitBooking(`${uniq("e03")} ${"no shellfish ".repeat(25)}`);
      const page = await driver.readPage();
      expect(page.blocks).toEqual([copyright.line(), copyright.description, booked(fiona.email), BACK]);
    } finally {
      await cancelAll(driver, await linksSince(driver, fiona, since));
    }
  });

  test("the note is shown nowhere: not on the confirmation, in the mail, on the cancel page or on the list", async ({ driver }) => {
    const since = await mark(driver);
    const note = uniq("e03");
    try {
      await driver.signInAs(fiona);
      await driver.chooseSeminar(copyright.title);
      await driver.submitBooking(note);
      expect(JSON.stringify(await driver.readPage())).not.toContain(note);
      const mails = await mailsTo(driver, fiona.email, since);
      expect(mails).toHaveLength(1);
      const [mail] = mails;
      expect(mail!.body).not.toContain(note);
      await driver.openAddress(cancelLinkIn(mail!));
      expect(JSON.stringify(await driver.readPage())).not.toContain(note);
      await driver.openSite();
      expect(JSON.stringify(await driver.readSeminarList())).not.toContain(note);
    } finally {
      await cancelAll(driver, await linksSince(driver, fiona, since));
    }
  });
});

test.describe("[S-03.01.08] One active place per person", () => {
  test("a booking for a seminar the member already has a place on is refused, and the form is shown again", async ({ driver }) => {
    const since = await mark(driver);
    await driver.signInAs(helen);
    await driver.chooseSeminar(statistics.title);
    await driver.submitBooking(uniq("e03"));
    const page = await driver.readPage();
    expect(page.blocks).toEqual([statistics.line(), statistics.description, DUPLICATE, "Name: Helen Cho", CLOSES]);
    expect(page.buttons).toEqual(["Sign up"]);
    expect(await mailsTo(driver, helen.email, since)).toEqual([]);
  });

  test("after cancelling, the member can book the same seminar again", async ({ driver }) => {
    const since = await mark(driver);
    try {
      await driver.signInAs(fiona);
      await driver.chooseSeminar(copyright.title);
      await driver.submitBooking(uniq("e03"));
      await cancelAll(driver, await linksSince(driver, fiona, since));
      await driver.openSite();
      await driver.chooseSeminar(copyright.title);
      await driver.submitBooking(uniq("e03"));
      expect((await driver.readPage()).blocks).toContain(booked(fiona.email));
      expect(await linksSince(driver, fiona, since)).toHaveLength(2);
    } finally {
      await cancelAll(driver, await linksSince(driver, fiona, since));
    }
  });

  test("on a full seminar, a member who has a place gets the duplicate message, not the full one", async ({ driver }) => {
    const since = await mark(driver);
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
      await cancelAll(driver, await linksSince(driver, helen, since));
    }
  });

  // On the new application a reload of a hydrated result asks for the list instead (operator-directed difference,
  // docs/system-design.md section 14).
  test("reloading the confirmation sends the booking again: the duplicate message, and nothing more is booked", async ({ driver }) => {
    const since = await mark(driver);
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
      await cancelAll(driver, await linksSince(driver, fiona, since));
    }
  });
});

test.describe("[S-03.01.09] Refusal when the seminar is full", () => {
  test("a seminar the list shows as Full still takes one more booking, and the next one is refused", async ({ driver }) => {
    const helenSince = await mark(driver);
    try {
      await driver.signInAs(helen);
      expect(await placesOf(driver, ethics.title)).toBe("Full");
      await driver.chooseSeminar(ethics.title);
      await driver.submitBooking(uniq("e03"));
      expect((await driver.readPage()).blocks).toContain(booked(helen.email));

      await driver.signOut();
      await driver.signInAs(fiona);
      await driver.chooseSeminar(ethics.title);
      await driver.submitBooking(uniq("e03"));
      const page = await driver.readPage();
      expect(page.blocks).toEqual([ethics.line(), ethics.description, FULL, "Name: Fiona Grant", CLOSES]);
      expect(page.buttons).toEqual(["Sign up"]);
    } finally {
      await cancelAll(driver, await linksSince(driver, helen, helenSince));
    }
  });

  test("cancelled bookings do not count: once a place is cancelled, the refused member can book", async ({ driver }) => {
    const since = await mark(driver);
    try {
      await driver.signInAs(helen);
      await driver.chooseSeminar(ethics.title);
      await driver.submitBooking(uniq("e03"));
      await driver.signOut();
      await driver.signInAs(fiona);
      await driver.chooseSeminar(ethics.title);
      await driver.submitBooking(uniq("e03"));
      expect((await driver.readPage()).blocks).toContain(FULL);

      await cancelAll(driver, await linksSince(driver, helen, since));
      await driver.openSite();
      await driver.chooseSeminar(ethics.title);
      await driver.submitBooking(uniq("e03"));
      expect((await driver.readPage()).blocks).toContain(booked(fiona.email));
    } finally {
      await cancelAll(driver, [...(await linksSince(driver, helen, since)), ...(await linksSince(driver, fiona, since))]);
    }
  });
});

test.describe("[S-03.01.10] Waiting-list setting", () => {
  test("with the waiting list off, a full seminar refuses with the full message and nothing else happens", async ({ driver }) => {
    const since = await mark(driver);
    try {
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
      expect(await mailsTo(driver, fiona.email, since)).toEqual([]);
    } finally {
      await cancelAll(driver, await linksSince(driver, helen, since));
    }
  });
});

test.describe("[S-03.01.11] Place booked", () => {
  test("the page says the place is booked and where the confirmation went, with a link back to the list and no form @smoke", async ({ driver }) => {
    const since = await mark(driver);
    try {
      await driver.signInAs(fiona);
      await driver.chooseSeminar(copyright.title);
      await driver.submitBooking(uniq("e03"));
      const page = await driver.readPage();
      expect(page.heading).toBe(copyright.title);
      expect(page.blocks).toEqual([copyright.line(), copyright.description, booked(fiona.email), BACK]);
      expect(page.links).toEqual(["Back to the list"]);
      expect(page.fields).toEqual([]);
      expect(page.buttons).toEqual([]);
      expect(await linksSince(driver, fiona, since)).toHaveLength(1);
    } finally {
      await cancelAll(driver, await linksSince(driver, fiona, since));
    }
  });

  test("the booking is recorded for the member under their name and takes a place", async ({ driver }) => {
    const since = await mark(driver);
    try {
      await driver.signInAs(fiona);
      const before = await placesOf(driver, copyright.title);
      await driver.chooseSeminar(copyright.title);
      await driver.submitBooking(uniq("e03"));
      expect(await placesOf(driver, copyright.title)).toBe(`${Number.parseInt(before, 10) - 1} left`);
      const [link] = await linksSince(driver, fiona, since);
      await driver.openAddress(link!);
      expect((await driver.readPage()).blocks[0]).toBe(`Cancel the place for Fiona Grant at ${copyright.title} on ${longDate(7)} at 15:00?`);
    } finally {
      await cancelAll(driver, await linksSince(driver, fiona, since));
    }
  });

  test("Back to the list after booking leads to the list", async ({ driver }) => {
    const since = await mark(driver);
    try {
      await driver.signInAs(fiona);
      await driver.chooseSeminar(copyright.title);
      await driver.submitBooking(uniq("e03"));
      await driver.followLink("Back to the list");
      expect((await driver.readSeminarList()).heading).toBe("Upcoming seminars");
    } finally {
      await cancelAll(driver, await linksSince(driver, fiona, since));
    }
  });
});

test.describe("[S-03.01.13] Session lost while the booking form is open", () => {
  test("a booking sent after the session was lost asks for sign-in, then shows the list, and books nothing", async ({ driver }) => {
    const since = await mark(driver);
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
      expect(await mailsTo(driver, helen.email, since)).toEqual([]);
      // Nothing was booked: booking the seminar now is accepted, not refused as a second place.
      await driver.chooseSeminar(copyright.title);
      await driver.submitBooking(uniq("e03"));
      expect((await driver.readPage()).blocks).toContain(booked(helen.email));
    } finally {
      await cancelAll(driver, await linksSince(driver, helen, since));
    }
  });
});
