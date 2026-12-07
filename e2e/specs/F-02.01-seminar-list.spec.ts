import { test, expect, accountsFor, SEMINARS, listDate, seededRows } from "../fixtures";
import type { Seminar } from "../fixtures";

const { dataManagement, presenting, copyright, ethics, statistics, openAccess, grantProposals, spreadsheets } = SEMINARS;

const { sarah } = accountsFor["F-02.01"];

/** A seeded seminar's row as the list shows it, with the places it shows. */
const row = (seminar: Seminar, places: string) =>
  ({ date: listDate(seminar.day), time: seminar.time, title: seminar.title, room: seminar.room, places, link: "Sign up" });

/** The seeded seminars dated today or later, in the order the list shows them (e2e/README.md). */
const COMING = () => [
  row(dataManagement, "23 left"),
  row(presenting, "16 left"),
  row(copyright, "30 left"),
  row(ethics, "Full"),
  row(statistics, "18 left"),
  row(openAccess, "24 left"),
];

test.describe("[S-02.01.01] See which seminars are coming up", () => {
  test("lists every seminar dated today or later, and none dated before today, without signing in @smoke", { tag: ["@A1", "@A26"] }, async ({ driver }) => {
    await driver.openSite();
    const list = await driver.readSeminarList();
    expect(list.heading).toBe("Upcoming seminars");
    expect(seededRows(list.rows).map((r) => r.title)).toEqual(COMING().map((r) => r.title));
    expect(list.rows.map((r) => r.title)).not.toContain(grantProposals.title);
    expect(list.rows.map((r) => r.title)).not.toContain(spreadsheets.title);
  });

  test("keeps today's seminar on the list although booking for it has closed", { tag: ["@A26"] }, async ({ driver }) => {
    await driver.openSite();
    const list = await driver.readSeminarList();
    expect(list.rows.find((r) => r.title === dataManagement.title)?.date).toBe(listDate(0));
  });

  test("shows all coming seminars on one page, with no paging", async ({ driver }) => {
    await driver.openSite();
    const list = await driver.readSeminarList();
    expect(seededRows(list.rows)).toHaveLength(6);
    const page = await driver.readPage();
    expect(page.links.filter((l) => /next|previous|more|page \d/i.test(l))).toEqual([]);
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

  test("an old bookmark of the list's address /index.php shows the list", { tag: ["@A38"] }, async ({ driver }) => {
    await driver.openSite();
    const list = await driver.readSeminarList();
    await driver.openOldBookmark("/index.php");
    const bookmarked = await driver.readSeminarList();
    expect(bookmarked.heading).toBe("Upcoming seminars");
    expect(bookmarked.columns).toEqual(list.columns);
    expect(seededRows(bookmarked.rows)).toEqual(seededRows(list.rows));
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
    expect(titles.indexOf(copyright.title)).toBe(titles.indexOf(ethics.title) - 1);
  });
});

test.describe("[S-02.01.03] What the list shows for each seminar", () => {
  test("shows each seminar's date, start time, title, room and places as recorded", async ({ driver }) => {
    await driver.openSite();
    const list = await driver.readSeminarList();
    expect(seededRows(list.rows)).toEqual(COMING());
  });

  test("heads the columns Date, Time, Seminar, Room and Places", { tag: ["@A25", "@QR-12"] }, async ({ driver }) => {
    await driver.openSite();
    expect((await driver.readSeminarList()).columns).toEqual(["Date", "Time", "Seminar", "Room", "Places", ""]);
  });

  test("does not show the seminars' descriptions", async ({ driver }) => {
    await driver.openSite();
    const list = await driver.readSeminarList();
    const shown = [...list.blocks, ...list.rows.flatMap((r) => Object.values(r))].join(" ");
    // The opening words of each description, so that a shortened description is caught too.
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
    expect(list.rows.find((r) => r.title === dataManagement.title)).toEqual(COMING()[0]);
    expect(list.blocks.join(" ")).not.toMatch(/booked|closed|your place/i);
  });
});

test.describe("[S-02.01.04] Places left or Full", () => {
  test("shows the places left as '<n> left' and a seminar with no places left as 'Full'", async ({ driver }) => {
    await driver.openSite();
    const places = Object.fromEntries(seededRows((await driver.readSeminarList()).rows).map((r) => [r.title, r.places]));
    expect(places).toEqual({
      [dataManagement.title]: "23 left",
      [presenting.title]: "16 left",
      [copyright.title]: "30 left",
      [ethics.title]: "Full",
      [statistics.title]: "18 left",
      [openAccess.title]: "24 left",
    });
  });
});

test.describe("[S-02.01.05] Go from the list to booking a seminar", () => {
  test("gives every listed seminar a 'Sign up' link, full and closed ones included", async ({ driver }) => {
    await driver.openSite();
    const rows = seededRows((await driver.readSeminarList()).rows);
    expect(rows.map((r) => r.link)).toEqual(rows.map(() => "Sign up"));
  });

  test("leads a visitor who is not signed in to the sign-in form first", { tag: ["@A1"] }, async ({ driver }) => {
    await driver.openSite();
    await driver.chooseSeminar(statistics.title);
    const page = await driver.readPage();
    expect(page.heading).toBe("Sign in");
    expect(page.fields.map((f) => f.label)).toEqual(["Email address", "Password"]);
  });

  test("leads a signed-in member of staff to the booking form of the seminar chosen, even when it is full", async ({ driver }) => {
    await driver.signInAs(sarah);
    await driver.openSite();
    await driver.chooseSeminar(ethics.title);
    const page = await driver.readPage();
    expect(page.heading).toBe(ethics.title);
    expect(page.buttons).toEqual(["Sign up"]);
  });

  test("leads to 'Sign-up for this seminar has closed.' for a seminar whose booking has closed", async ({ driver }) => {
    await driver.signInAs(sarah);
    await driver.openSite();
    await driver.chooseSeminar(dataManagement.title);
    const page = await driver.readPage();
    expect(page.heading).toBe(dataManagement.title);
    expect(page.blocks).toContain("Sign-up for this seminar has closed.");
    expect(page.buttons).toEqual([]);
  });
});
