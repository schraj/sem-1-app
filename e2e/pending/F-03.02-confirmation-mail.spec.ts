import { test, expect, uniq, accountsFor } from "../fixtures";

// F-03.02 Confirmation mail. Account: Priya (seeded places on Ethics in Fieldwork and Open Access Publishing). Every
// booking a test makes is cancelled again through its own mailed link before the test ends.
const { priya } = accountsFor["F-03.02"];

type MailRead = { to: string; from: string; subject: string; body: string; headerNames: string[]; raw: string; received: string };
type Actor = {
  signInAs(account: typeof priya): Promise<void>;
  chooseSeminar(title: string): Promise<void>;
  submitBooking(dietary: string): Promise<void>;
  openSite(): Promise<void>;
  openAddress(address: string): Promise<void>;
  confirmCancellation(): Promise<void>;
  readPage(): Promise<{ blocks: string[]; buttons: string[] }>;
  readMailsTo(email: string, since: Date): Promise<MailRead[]>;
};

const OWN_ADDRESSES = [priya.email, "staffdev@example.org"];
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

const COPYRIGHT = "Copyright for Teaching"; // seeded: +7 days, 15:00, Library Seminar Room
const SENDER = "Staff Development <staffdev@example.org>";
const LINK_INTRO = "If you can no longer come, please cancel so that someone else can have the place:";
const NOT_FOUND = "This booking could not be found, or it has already been cancelled.";

/** The cancel link of a confirmation mail: the line after the sentence that introduces it. */
function cancelLinkIn(mail: { body: string }): string {
  const lines = mail.body.split(/\r?\n/);
  const at = lines.indexOf(LINK_INTRO);
  const link = at < 0 ? undefined : lines[at + 1];
  if (!link) throw new Error("the confirmation mail has no cancel link");
  return link;
}

/** The value of a header of the mail as received ("" when it has none). */
function header(mail: { raw: string }, name: string): string {
  const head = mail.raw.slice(0, mail.raw.search(/\r?\n\r?\n/)).replace(/\r?\n[ \t]+/g, " ");
  const line = head.split(/\r?\n/).find((l) => l.slice(0, l.indexOf(":")).trim().toLowerCase() === name);
  return line ? line.slice(line.indexOf(":") + 1).trim() : "";
}

/** The one mail of a booking (a setup failure when there is not exactly one). */
function one(mails: MailRead[]): MailRead {
  const [mail, ...more] = mails;
  if (!mail || more.length) throw new Error(`setup: ${mails.length} confirmation mails, expected 1`);
  return mail;
}

/** Signs in as Priya, books Copyright for Teaching with this note, and returns the mails received since `since`. */
async function bookCopyright(driver: Actor, since: Mark, note = uniq("e03")): Promise<MailRead[]> {
  await driver.signInAs(priya);
  await driver.chooseSeminar(COPYRIGHT);
  await driver.submitBooking(note);
  return mailsTo(driver, priya.email, since);
}

/** Cancels each booking through its mailed link, where the link still offers to cancel it. */
async function cancelAll(driver: Actor, since: Mark) {
  for (const mail of await mailsTo(driver, priya.email, since)) {
    await driver.openAddress(cancelLinkIn(mail));
    if ((await driver.readPage()).buttons.includes("Yes, cancel my place")) await driver.confirmCancellation();
  }
}

test.describe("[S-03.02.01] Who gets the confirmation mail", () => {
  test("an accepted booking sends exactly one mail, to the member's address, from the configured sender @smoke", async ({ driver }) => {
    const since = await mark(driver);
    try {
      const mails = await bookCopyright(driver, since);
      expect(mails).toHaveLength(1);
      expect(mails.map((m) => [m.to, m.from])).toEqual([[priya.email, SENDER]]);
    } finally {
      await cancelAll(driver, since);
    }
  });

  test("a refused booking sends no mail", async ({ driver }) => {
    const since = await mark(driver);
    await driver.signInAs(priya);
    // Priya has a place on Open Access Publishing (seeded): the booking is refused as a second place.
    await driver.chooseSeminar("Open Access Publishing");
    await driver.submitBooking(uniq("e03"));
    expect((await driver.readPage()).blocks).toContain("You already have a place on this seminar.");
    expect(await mailsTo(driver, priya.email, since)).toEqual([]);
  });

  test("cancelling a booking sends no mail", async ({ driver }) => {
    const since = await mark(driver);
    try {
      const mail = one(await bookCopyright(driver, since));
      const cancelled = await mark(driver);
      await driver.openAddress(cancelLinkIn(mail));
      await driver.confirmCancellation();
      expect((await driver.readPage()).blocks).toContain(`Your place at ${COPYRIGHT} has been cancelled. Thank you for letting us know.`);
      expect(await mailsTo(driver, priya.email, cancelled)).toEqual([]);
    } finally {
      await cancelAll(driver, since);
    }
  });

  test("nobody else is sent a copy: one addressee, no copy lines, nothing to the sender's address", async ({ driver }) => {
    const since = await mark(driver);
    try {
      const mail = one(await bookCopyright(driver, since));
      expect(mail.to).toBe(priya.email);
      expect(mail.headerNames).not.toContain("cc");
      expect(mail.headerNames).not.toContain("bcc");
      expect(await mailsTo(driver, "staffdev@example.org", since)).toEqual([]);
    } finally {
      await cancelAll(driver, since);
    }
  });
});

test.describe("[S-03.02.02] Content of the confirmation mail", () => {
  test("the subject names the seminar", async ({ driver }) => {
    const since = await mark(driver);
    try {
      const mail = one(await bookCopyright(driver, since));
      expect(mail.subject).toBe(`Your place at: ${COPYRIGHT}`);
    } finally {
      await cancelAll(driver, since);
    }
  });

  test("the body greets the member and gives the seminar, its date, time and room, the cancel link and the sign-off, line by line", async ({ driver }) => {
    const since = await mark(driver);
    try {
      const mail = one(await bookCopyright(driver, since));
      expect(mail.body.split(/\r?\n/)).toEqual([
        "Dear Priya Shah,",
        "",
        "Thank you for signing up. Your place is booked:",
        "",
        `  ${COPYRIGHT}`,
        `  ${longDate(7)} at 15:00`,
        "  Library Seminar Room",
        "",
        LINK_INTRO,
        cancelLinkIn(mail),
        "",
        "Staff Development",
        "",
        "",
      ]);
    } finally {
      await cancelAll(driver, since);
    }
  });

  test("the dietary note is not in the mail", async ({ driver }) => {
    const since = await mark(driver);
    const note = uniq("e03");
    try {
      const mail = one(await bookCopyright(driver, since, note));
      expect(mail.raw).not.toContain(note);
    } finally {
      await cancelAll(driver, since);
    }
  });
});

test.describe("[S-03.02.03] Cancel link in the confirmation mail", () => {
  test("the link is the site's address with a second slash before the cancel page, and it opens this booking", async ({ driver }) => {
    const since = await mark(driver);
    try {
      const mail = one(await bookCopyright(driver, since));
      const link = cancelLinkIn(mail);
      // The shipped site address ends in a slash, so the link has two.
      expect(link).toMatch(/^https?:\/\/[^/\s]+\/\/\S+$/);
      await driver.openAddress(link);
      expect((await driver.readPage()).blocks[0]).toBe(`Cancel the place for Priya Shah at ${COPYRIGHT} on ${longDate(7)} at 15:00?`);
    } finally {
      await cancelAll(driver, since);
    }
  });

  test("each booking gets its own link, a booking made again after cancelling included", async ({ driver }) => {
    const since = await mark(driver);
    try {
      const first = one(await bookCopyright(driver, since));
      await driver.openAddress(cancelLinkIn(first));
      await driver.confirmCancellation();
      await driver.openSite();
      await driver.chooseSeminar(COPYRIGHT);
      await driver.submitBooking(uniq("e03"));
      const mails = await mailsTo(driver, priya.email, since);
      expect(mails).toHaveLength(2);
      const [oldLink = "", newLink = ""] = mails.map(cancelLinkIn);
      expect(newLink).not.toBe(oldLink);
      await driver.openAddress(oldLink);
      expect((await driver.readPage()).blocks[0]).toBe(NOT_FOUND);
      await driver.openAddress(newLink);
      expect((await driver.readPage()).buttons).toEqual(["Yes, cancel my place"]);
    } finally {
      await cancelAll(driver, since);
    }
  });
});

test.describe("[S-03.02.05] Form and headers of the confirmation mail", () => {
  test("the mail is plain text in UTF-8 and carries no Date, MIME-Version or Content-Transfer-Encoding header", async ({ driver }) => {
    const since = await mark(driver);
    try {
      const mail = one(await bookCopyright(driver, since));
      expect(header(mail, "content-type")).toBe("text/plain; charset=utf-8");
      expect(mail.headerNames).toEqual(expect.arrayContaining(["to", "subject", "from", "content-type"]));
      for (const absent of ["date", "mime-version", "content-transfer-encoding"]) expect(mail.headerNames).not.toContain(absent);
    } finally {
      await cancelAll(driver, since);
    }
  });

  test("the To line is the bare email address, without the person's name", async ({ driver }) => {
    const since = await mark(driver);
    try {
      const mail = one(await bookCopyright(driver, since));
      expect(header(mail, "to")).toBe("priya.shah@example.org");
    } finally {
      await cancelAll(driver, since);
    }
  });

  test("every line ends in CR LF and the body ends with the sign-off followed by an empty line", async ({ driver }) => {
    const since = await mark(driver);
    try {
      const mail = one(await bookCopyright(driver, since));
      expect(mail.raw).not.toMatch(/[^\r]\n/);
      expect(mail.body.endsWith("\r\nStaff Development\r\n\r\n")).toBe(true);
    } finally {
      await cancelAll(driver, since);
    }
  });

  // A known regression on the new application, listed in the design with the recommendation to keep it (#139).
  test("the envelope sender is the web server's own account, not the configured sender", async ({ driver }) => {
    const since = await mark(driver);
    try {
      const mail = one(await bookCopyright(driver, since));
      expect(header(mail, "return-path")).toMatch(/^<?www-data@[^>\s]+>?$/);
    } finally {
      await cancelAll(driver, since);
    }
  });
});
