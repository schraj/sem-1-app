import { test, expect, accountsFor } from "../fixtures";

const { sarah } = accountsFor["F-04.01"];

const SITE_NAME = "Staff Development Seminars";
const FOOTER = "Questions about a seminar? Contact staffdev@example.org";

/** What these specs read from a page (a part of the driver's page reading). */
type Reading = { title: string; siteName: string; siteNameLinksToList: boolean; heading: string; blocks: string[]; links: string[]; buttons: string[]; fields: { label: string }[]; footer: string };
/** The driver's actions these specs use. */
type Visitor = {
  openSite(): Promise<void>;
  startSignIn(): Promise<void>;
  openCancelLinkFor(reference: string): Promise<void>;
  signInAs(account: typeof sarah): Promise<void>;
  chooseSeminar(title: string): Promise<void>;
  readPage(): Promise<Reading>;
};

/**
 * Visits each kind of page a person meets, signed out and then signed in as Sarah (sign-in only), and reads each:
 * the list, the sign-in form, the cancel page (from a link that matches no booking), a booking form and a closed
 * booking page. Nothing is booked or cancelled.
 */
async function everyPage(driver: Visitor): Promise<Array<[string, Reading]>> {
  const seen: Array<[string, Reading]> = [];
  await driver.openSite();
  seen.push(["the list, signed out", await driver.readPage()]);
  await driver.startSignIn();
  seen.push(["the sign-in form", await driver.readPage()]);
  await driver.openCancelLinkFor("0");
  seen.push(["the cancel page", await driver.readPage()]);
  await driver.signInAs(sarah);
  seen.push(["the list, signed in", await driver.readPage()]);
  await driver.chooseSeminar("Copyright for Teaching");
  seen.push(["a booking form", await driver.readPage()]);
  await driver.openSite();
  await driver.chooseSeminar("Introduction to Research Data Management");
  seen.push(["a closed booking page", await driver.readPage()]);
  return seen;
}

test.describe("[S-04.01.01] Site name shown on every page", () => {
  test("shows the site name at the top of every page as a link to the seminar list @smoke", async ({ driver }) => {
    const seen = await everyPage(driver);
    expect(seen.map(([name, page]) => [name, page.siteName, page.siteNameLinksToList])).toEqual(seen.map(([name]) => [name, SITE_NAME, true]));
  });

  test("ends every page's browser title with the site name", async ({ driver }) => {
    for (const [name, page] of await everyPage(driver)) expect(page.title.endsWith(` - ${SITE_NAME}`), `${name}: ${page.title}`).toBe(true);
  });
});

test.describe("[S-04.01.02] Contact address shown in the footer and the sign-in help", () => {
  test("ends every page with the contact line naming the contact address", async ({ driver }) => {
    const seen = await everyPage(driver);
    expect(seen.map(([name, page]) => [name, page.footer])).toEqual(seen.map(([name]) => [name, FOOTER]));
  });

  test("tells a person on the sign-in form whom to email about a forgotten password, as plain text", async ({ driver }) => {
    await driver.openSite();
    await driver.startSignIn();
    const page = await driver.readPage();
    expect(page.blocks).toContain("Forgotten your password? Please email staffdev@example.org.");
    expect(page.links).not.toContain("staffdev@example.org");
  });
});

test.describe("[S-04.01.04] One site time zone governs every date", () => {
  test("counts today's seminar as today in Europe/London, the shipped time zone", async ({ driver }) => {
    const [y = 0, m = 0, d = 0] = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" })
      .format(new Date())
      .split("-")
      .map(Number);
    const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
    const month = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m - 1];
    await driver.openSite();
    const rows = (await driver.readSeminarList()).rows;
    expect(rows.find((r) => r.title === "Introduction to Research Data Management")?.date).toBe(`${weekday} ${d} ${month} ${y}`);
  });
});

test.describe("[S-04.01.05] Waiting-list switch has no working effect", () => {
  test("no page shows, offers or mentions a waiting list", async ({ driver }) => {
    for (const [name, page] of await everyPage(driver)) {
      const text = [page.heading, ...page.blocks, ...page.links, ...page.buttons, ...page.fields.map((f) => f.label), page.footer].join(" ");
      expect(text, name).not.toMatch(/waiting[ -]?list|wait list|waitlist/i);
    }
  });
});

test.describe("[S-04.01.08] Booking closing hour is set in the configuration file", () => {
  test("tells the person on the booking form that sign-up closes at 17:00 the day before", async ({ driver }) => {
    await driver.signInAs(sarah);
    await driver.openSite();
    await driver.chooseSeminar("Open Access Publishing");
    const page = await driver.readPage();
    expect(page.blocks).toContain("Sign-up closes at 17:00 the day before.");
  });
});
