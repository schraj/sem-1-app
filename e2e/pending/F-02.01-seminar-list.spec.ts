import { test, expect, accountsFor, SEMINARS, listDate, seededRows } from "../fixtures";
import type { Seminar } from "../fixtures";

const { sarah } = accountsFor["F-02.01"];

const { dataManagement, presenting, copyright, ethics, statistics, openAccess } = SEMINARS;

// The tests of this feature that need only the list are in e2e/specs/.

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
});

test.describe("[S-02.01.03] What the list shows for each seminar", () => {
  test("does not say that the signed-in person has a place, nor that booking has closed", async ({ driver }) => {
    // Sarah has a place on today's seminar, for which booking has closed.
    await driver.signInAs(sarah);
    await driver.openSite();
    const list = await driver.readSeminarList();
    expect(list.rows.find((r) => r.title === dataManagement.title)).toEqual(COMING()[0]);
    expect(list.blocks.join(" ")).not.toMatch(/booked|closed|your place/i);
  });
});

test.describe("[S-02.01.05] Go from the list to booking a seminar", () => {
  test("leads a visitor who is not signed in to the sign-in form first", async ({ driver }) => {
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
