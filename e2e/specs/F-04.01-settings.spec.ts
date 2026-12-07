import { test, expect, SEMINARS, listDate } from "../fixtures";

// F-04.01 Site settings. The tests of this feature that also open a booking form, a closed booking page or the cancel
// page are in e2e/pending/ until those are built.
const { dataManagement } = SEMINARS;

test.describe("[S-04.01.02] Contact address shown in the footer and the sign-in help", () => {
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
    await driver.openSite();
    const rows = (await driver.readSeminarList()).rows;
    expect(rows.find((r) => r.title === dataManagement.title)?.date).toBe(listDate(0));
  });
});
