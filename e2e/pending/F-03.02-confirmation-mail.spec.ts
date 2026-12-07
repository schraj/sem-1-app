import { test, expect, uniq, accountsFor, SEMINARS, longDate, cancelLinkIn, cancelBookingsMailedAfter } from "../fixtures";
import type { Driver, Mail, MailMark } from "../fixtures";

// F-03.02 Confirmation mail. Account: Priya (seeded places on Ethics in Fieldwork and Open Access Publishing). Every
// booking a test makes is cancelled again through its own mailed link before the test ends.
const { priya } = accountsFor["F-03.02"];

const { copyright } = SEMINARS;
const COPYRIGHT = copyright.title;
const SENDER = "Staff Development <staffdev@example.org>";
const LINK_INTRO = "If you can no longer come, please cancel so that someone else can have the place:";
const NOT_FOUND = "This booking could not be found, or it has already been cancelled.";

/** The value of a header of the mail as received ("" when it has none). */
function header(mail: { raw: string }, name: string): string {
  const head = mail.raw.slice(0, mail.raw.search(/\r?\n\r?\n/)).replace(/\r?\n[ \t]+/g, " ");
  const line = head.split(/\r?\n/).find((l) => l.slice(0, l.indexOf(":")).trim().toLowerCase() === name);
  return line ? line.slice(line.indexOf(":") + 1).trim() : "";
}

/** The one mail of a booking (a setup failure when there is not exactly one). */
function one(mails: Mail[]): Mail {
  const [mail, ...more] = mails;
  if (!mail || more.length) throw new Error(`setup: ${mails.length} confirmation mails, expected 1`);
  return mail;
}

/** Signs in as Priya, books Copyright for Teaching with this note, and returns the mails received after the mark. */
async function bookCopyright(driver: Driver, since: MailMark, note = uniq("e03")): Promise<Mail[]> {
  await driver.signInAs(priya);
  await driver.chooseSeminar(COPYRIGHT);
  await driver.submitBooking(note);
  return driver.readMailsTo(priya.email, since);
}

test.describe("[S-03.02.01] Who gets the confirmation mail", () => {
  test("an accepted booking sends exactly one mail, to the member's address, from the configured sender @smoke", async ({ driver }) => {
    const since = await driver.markMailbox();
    try {
      const mails = await bookCopyright(driver, since);
      expect(mails).toHaveLength(1);
      expect(mails.map((m) => [m.to, m.from])).toEqual([[priya.email, SENDER]]);
    } finally {
      await cancelBookingsMailedAfter(driver, [priya], since);
    }
  });

  test("a refused booking sends no mail", async ({ driver }) => {
    const since = await driver.markMailbox();
    await driver.signInAs(priya);
    // Priya has a place on Open Access Publishing (seeded): the booking is refused as a second place.
    await driver.chooseSeminar("Open Access Publishing");
    await driver.submitBooking(uniq("e03"));
    expect((await driver.readPage()).blocks).toContain("You already have a place on this seminar.");
    expect(await driver.readMailsTo(priya.email, since)).toEqual([]);
  });

  test("cancelling a booking sends no mail", async ({ driver }) => {
    const since = await driver.markMailbox();
    try {
      const mail = one(await bookCopyright(driver, since));
      const cancelled = await driver.markMailbox();
      await driver.openAddress(cancelLinkIn(mail));
      await driver.confirmCancellation();
      expect((await driver.readPage()).blocks).toContain(`Your place at ${COPYRIGHT} has been cancelled. Thank you for letting us know.`);
      expect(await driver.readMailsTo(priya.email, cancelled)).toEqual([]);
    } finally {
      await cancelBookingsMailedAfter(driver, [priya], since);
    }
  });

  test("nobody else is sent a copy: one addressee, no copy lines, nothing to the sender's address", async ({ driver }) => {
    const since = await driver.markMailbox();
    try {
      const mail = one(await bookCopyright(driver, since));
      expect(mail.to).toBe(priya.email);
      expect(mail.headerNames).not.toContain("cc");
      expect(mail.headerNames).not.toContain("bcc");
      expect(await driver.readMailsTo("staffdev@example.org", since)).toEqual([]);
    } finally {
      await cancelBookingsMailedAfter(driver, [priya], since);
    }
  });
});

test.describe("[S-03.02.02] Content of the confirmation mail", () => {
  test("the subject names the seminar", async ({ driver }) => {
    const since = await driver.markMailbox();
    try {
      const mail = one(await bookCopyright(driver, since));
      expect(mail.subject).toBe(`Your place at: ${COPYRIGHT}`);
    } finally {
      await cancelBookingsMailedAfter(driver, [priya], since);
    }
  });

  test("the body greets the member and gives the seminar, its date, time and room, the cancel link and the sign-off, line by line", async ({ driver }) => {
    const since = await driver.markMailbox();
    try {
      const mail = one(await bookCopyright(driver, since));
      expect(mail.body.split(/\r?\n/)).toEqual([
        "Dear Priya Shah,",
        "",
        "Thank you for signing up. Your place is booked:",
        "",
        `  ${COPYRIGHT}`,
        `  ${longDate(copyright.day)} at ${copyright.time}`,
        `  ${copyright.room}`,
        "",
        LINK_INTRO,
        cancelLinkIn(mail),
        "",
        "Staff Development",
        "",
        "",
      ]);
    } finally {
      await cancelBookingsMailedAfter(driver, [priya], since);
    }
  });

  test("the dietary note is not in the mail", async ({ driver }) => {
    const since = await driver.markMailbox();
    const note = uniq("e03");
    try {
      const mail = one(await bookCopyright(driver, since, note));
      expect(mail.raw).not.toContain(note);
    } finally {
      await cancelBookingsMailedAfter(driver, [priya], since);
    }
  });
});

test.describe("[S-03.02.03] Cancel link in the confirmation mail", () => {
  test("the link is the site's address with a second slash before the cancel page, and it opens this booking", async ({ driver }) => {
    const since = await driver.markMailbox();
    try {
      const mail = one(await bookCopyright(driver, since));
      const link = cancelLinkIn(mail);
      // The shipped site address ends in a slash, so the link has two.
      expect(link).toMatch(/^https?:\/\/[^/\s]+\/\/\S+$/);
      await driver.openAddress(link);
      expect((await driver.readPage()).blocks[0]).toBe(`Cancel the place for Priya Shah at ${COPYRIGHT} on ${longDate(copyright.day)} at ${copyright.time}?`);
    } finally {
      await cancelBookingsMailedAfter(driver, [priya], since);
    }
  });

  test("each booking gets its own link, a booking made again after cancelling included", async ({ driver }) => {
    const since = await driver.markMailbox();
    try {
      const first = one(await bookCopyright(driver, since));
      await driver.openAddress(cancelLinkIn(first));
      await driver.confirmCancellation();
      await driver.openSite();
      await driver.chooseSeminar(COPYRIGHT);
      await driver.submitBooking(uniq("e03"));
      const mails = await driver.readMailsTo(priya.email, since);
      expect(mails).toHaveLength(2);
      const [oldLink = "", newLink = ""] = mails.map(cancelLinkIn);
      expect(newLink).not.toBe(oldLink);
      await driver.openAddress(oldLink);
      expect((await driver.readPage()).blocks[0]).toBe(NOT_FOUND);
      await driver.openAddress(newLink);
      expect((await driver.readPage()).buttons).toEqual(["Yes, cancel my place"]);
    } finally {
      await cancelBookingsMailedAfter(driver, [priya], since);
    }
  });
});

test.describe("[S-03.02.05] Form and headers of the confirmation mail", () => {
  test("the mail is plain text in UTF-8 and carries no Date, MIME-Version or Content-Transfer-Encoding header", async ({ driver }) => {
    const since = await driver.markMailbox();
    try {
      const mail = one(await bookCopyright(driver, since));
      expect(header(mail, "content-type")).toBe("text/plain; charset=utf-8");
      expect(mail.headerNames).toEqual(expect.arrayContaining(["to", "subject", "from", "content-type"]));
      for (const absent of ["date", "mime-version", "content-transfer-encoding"]) expect(mail.headerNames).not.toContain(absent);
    } finally {
      await cancelBookingsMailedAfter(driver, [priya], since);
    }
  });

  test("the To line is the bare email address, without the person's name", async ({ driver }) => {
    const since = await driver.markMailbox();
    try {
      const mail = one(await bookCopyright(driver, since));
      expect(header(mail, "to")).toBe("priya.shah@example.org");
    } finally {
      await cancelBookingsMailedAfter(driver, [priya], since);
    }
  });

  test("every line ends in CR LF and the body ends with the sign-off followed by an empty line", async ({ driver }) => {
    const since = await driver.markMailbox();
    try {
      const mail = one(await bookCopyright(driver, since));
      expect(mail.raw).not.toMatch(/[^\r]\n/);
      expect(mail.body.endsWith("\r\nStaff Development\r\n\r\n")).toBe(true);
    } finally {
      await cancelBookingsMailedAfter(driver, [priya], since);
    }
  });

  // A known regression on the new application, listed in the design with the recommendation to keep it (#139).
  test("the envelope sender is the web server's own account, not the configured sender", async ({ driver }) => {
    const since = await driver.markMailbox();
    try {
      const mail = one(await bookCopyright(driver, since));
      expect(header(mail, "return-path")).toMatch(/^<?www-data@[^>\s]+>?$/);
    } finally {
      await cancelBookingsMailedAfter(driver, [priya], since);
    }
  });
});
