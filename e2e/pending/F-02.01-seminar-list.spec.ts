import { test, expect, accountsFor } from "../fixtures";

const { sarah } = accountsFor["F-02.01"];

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** The date `offset` days from today in Europe/London, written as the list writes it ("Mon 7 Dec 2026"). */
function listDate(offset: number): string {
  const [y = 0, m = 0, d = 0] = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" })
    .format(new Date())
    .split("-")
    .map(Number);
  const day = new Date(Date.UTC(y, m - 1, d + offset));
  return `${WEEKDAYS[day.getUTCDay()]} ${day.getUTCDate()} ${MONTHS[day.getUTCMonth()]} ${day.getUTCFullYear()}`;
}

/** The seeded seminars dated today or later, in the order the list shows them (e2e/README.md). */
const COMING = () => [
  { date: listDate(0), time: "09:30", title: "Introduction to Research Data Management", room: "Library Seminar Room", places: "23 left", link: "Sign up" },
  { date: listDate(1), time: "14:00", title: "Presenting with Confidence", room: "Main Hall Room 2", places: "16 left", link: "Sign up" },
  { date: listDate(7), time: "15:00", title: "Copyright for Teaching", room: "Library Seminar Room", places: "30 left", link: "Sign up" },
  { date: listDate(7), time: "13:30", title: "Ethics in Fieldwork", room: "Arts Tower 4.12", places: "Full", link: "Sign up" },
  { date: listDate(14), time: "10:00", title: "Statistics Refresher", room: "Maths Building 1.05", places: "18 left", link: "Sign up" },
  { date: listDate(30), time: "11:00", title: "Open Access Publishing", room: "Library Seminar Room", places: "24 left", link: "Sign up" },
];

/** The rows of the seeded seminars; seminars other tests create carry the run's prefix and are not read here. */
const seededRows = <T extends { title: string }>(rows: T[]) => rows.filter((r) => !r.title.startsWith("sem-1-"));

test.describe("[S-02.01.01] See which seminars are coming up", () => {
  test("lists every seminar dated today or later, and none dated before today, without signing in @smoke", async ({ driver }) => {
    await driver.openSite();
    const list = await driver.readSeminarList();
    expect(list.heading).toBe("Upcoming seminars");
    expect(seededRows(list.rows).map((r) => r.title)).toEqual(COMING().map((r) => r.title));
    expect(list.rows.map((r) => r.title)).not.toContain("Writing Grant Proposals");
    expect(list.rows.map((r) => r.title)).not.toContain("Spreadsheet Basics");
  });

  test("keeps today's seminar on the list although booking for it has closed", async ({ driver }) => {
    await driver.openSite();
    const list = await driver.readSeminarList();
    expect(list.rows.find((r) => r.title === "Introduction to Research Data Management")?.date).toBe(listDate(0));
  });

  test("shows the same list to a signed-in member of staff as to a visitor", async ({ driver }) => {
    await driver.openSite();
    const signedOut = await driver.readSeminarList();
    await driver.signInAs(sarah);
    await driver.openSite();
    const signedIn = await driver.readSeminarList();
    expect(seededRows(signedIn.rows)).toEqual(seededRows(signedOut.rows));
    expect(signedIn.heading).toBe("Upcoming seminars");
    expect(signedIn.columns).toEqual(signedOut.columns);
  });

  test("shows all coming seminars on one page, with no paging", async ({ driver }) => {
    await driver.openSite();
    const list = await driver.readSeminarList();
    expect(seededRows(list.rows)).toHaveLength(6);
    const page = await driver.readPage();
    expect(page.links.filter((l) => /next|previous|more|page \d/i.test(l))).toEqual([]);
  });
});

test.describe("[S-02.01.02] Order of the list", () => {
  test("orders the seminars by date, earliest first", async ({ driver }) => {
    await driver.openSite();
    const rows = seededRows((await driver.readSeminarList()).rows);
    expect(rows.map((r) => r.date)).toEqual(COMING().map((r) => r.date));
  });

  test("orders seminars on the same date by title, not by start time", async ({ driver }) => {
    await driver.openSite();
    const titles = seededRows((await driver.readSeminarList()).rows).map((r) => r.title);
    // Both on the same day: Copyright for Teaching at 15:00 comes before Ethics in Fieldwork at 13:30.
    expect(titles.indexOf("Copyright for Teaching")).toBe(titles.indexOf("Ethics in Fieldwork") - 1);
  });
});

test.describe("[S-02.01.03] What the list shows for each seminar", () => {
  test("shows each seminar's date, start time, title, room and places as recorded", async ({ driver }) => {
    await driver.openSite();
    const list = await driver.readSeminarList();
    expect(seededRows(list.rows)).toEqual(COMING());
  });

  test("heads the columns Date, Time, Seminar, Room and Places", async ({ driver }) => {
    await driver.openSite();
    expect((await driver.readSeminarList()).columns).toEqual(["Date", "Time", "Seminar", "Room", "Places", ""]);
  });

  test("does not show the seminars' descriptions", async ({ driver }) => {
    await driver.openSite();
    const list = await driver.readSeminarList();
    const shown = [...list.blocks, ...list.rows.flatMap((r) => Object.values(r))].join(" ");
    for (const description of [
      "A gentle run through the basics",
      "Small group discussion",
      "Storing, sharing and archiving research data",
      "Practical session, you will give a short talk",
      "What you can and cannot put on the course pages",
    ]) expect(shown).not.toContain(description);
  });

  test("does not say that the signed-in person has a place, nor that booking has closed", async ({ driver }) => {
    // Sarah has a place on today's seminar, for which booking has closed.
    await driver.signInAs(sarah);
    await driver.openSite();
    const list = await driver.readSeminarList();
    expect(list.rows.find((r) => r.title === "Introduction to Research Data Management")).toEqual(COMING()[0]);
    expect(list.blocks.join(" ")).not.toMatch(/booked|closed|your place/i);
  });
});

test.describe("[S-02.01.04] Places left or Full", () => {
  test("shows the places left as '<n> left' and a seminar with no places left as 'Full'", async ({ driver }) => {
    await driver.openSite();
    const places = Object.fromEntries(seededRows((await driver.readSeminarList()).rows).map((r) => [r.title, r.places]));
    expect(places).toEqual({
      "Introduction to Research Data Management": "23 left",
      "Presenting with Confidence": "16 left",
      "Copyright for Teaching": "30 left",
      "Ethics in Fieldwork": "Full",
      "Statistics Refresher": "18 left",
      "Open Access Publishing": "24 left",
    });
  });
});

test.describe("[S-02.01.05] Go from the list to booking a seminar", () => {
  test("gives every listed seminar a 'Sign up' link, full and closed ones included", async ({ driver }) => {
    await driver.openSite();
    const rows = seededRows((await driver.readSeminarList()).rows);
    expect(rows.map((r) => r.link)).toEqual(rows.map(() => "Sign up"));
  });

  test("leads a visitor who is not signed in to the sign-in form first", async ({ driver }) => {
    await driver.openSite();
    await driver.chooseSeminar("Statistics Refresher");
    const page = await driver.readPage();
    expect(page.heading).toBe("Sign in");
    expect(page.fields.map((f) => f.label)).toEqual(["Email address", "Password"]);
  });

  test("leads a signed-in member of staff to the booking form of the seminar chosen, even when it is full", async ({ driver }) => {
    await driver.signInAs(sarah);
    await driver.openSite();
    await driver.chooseSeminar("Ethics in Fieldwork");
    const page = await driver.readPage();
    expect(page.heading).toBe("Ethics in Fieldwork");
    expect(page.buttons).toEqual(["Sign up"]);
  });

  test("leads to 'Sign-up for this seminar has closed.' for a seminar whose booking has closed", async ({ driver }) => {
    await driver.signInAs(sarah);
    await driver.openSite();
    await driver.chooseSeminar("Introduction to Research Data Management");
    const page = await driver.readPage();
    expect(page.heading).toBe("Introduction to Research Data Management");
    expect(page.blocks).toContain("Sign-up for this seminar has closed.");
    expect(page.buttons).toEqual([]);
  });
});
