import { test, expect, uniq, accountsFor, SEMINARS, cancelBookingsMailedAfter } from "../fixtures";
import type { Driver, Mail, MailMark } from "../fixtures";

// F-03.02 Confirmation mail: the envelope-sender test. Its new-side result is a regression the operator agreed to keep
// (docs/differences.md D-19, #139) that no exception kind covers; it waits here for that decision.
const { priya } = accountsFor["F-03.02"];

const { copyright } = SEMINARS;
const COPYRIGHT = copyright.title;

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

test.describe("[S-03.02.05] Form and headers of the confirmation mail", () => {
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
