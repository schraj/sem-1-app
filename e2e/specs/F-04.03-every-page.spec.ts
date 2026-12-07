import { test, expect, accountsFor, SEMINARS, SITE_NAME, signedInAs, seededRows } from "../fixtures";

// F-04.03 Every page and failure. Account: sarah. The tests of this feature that also open a booking form, a closed
// booking page or the cancel page are in e2e/pending/ until those are built.
const { sarah } = accountsFor["F-04.03"];

const { dataManagement, presenting, copyright, ethics, statistics, openAccess } = SEMINARS;

test.describe("[S-04.03.06] Meaning is carried by words, not only colour", () => {
  test("says 'Full' in words for a full seminar and '<n> left' otherwise", async ({ driver }) => {
    await driver.openSite();
    const places = seededRows((await driver.readSeminarList()).rows).map((r) => r.places);
    expect(places).toContain("Full");
    for (const p of places) expect(p).toMatch(/^(Full|\d+ left)$/);
  });

  test("the site icon answers at the browser's default icon address @new-only", async ({ driver }) => {
    const icon = await driver.fetchAddress("/favicon.ico");
    expect(icon.status).toBe(200);
  });
});

test.describe("[S-04.03.07] Accessibility as the pages have it", () => {
  test("labels the sign-in fields with visible text and the button with its action", async ({ driver }) => {
    await driver.openSite();
    await driver.startSignIn();
    const page = await driver.readPage();
    expect(page.fields.map(({ label, kind }) => ({ label, kind }))).toEqual([
      { label: "Email address", kind: "text" },
      { label: "Password", kind: "password" },
    ]);
    expect(page.buttons).toEqual(["Sign in"]);
  });

  test("gives the seminar list a header row: Date, Time, Seminar, Room, Places and an empty one", async ({ driver }) => {
    await driver.openSite();
    expect((await driver.readSeminarList()).columns).toEqual(["Date", "Time", "Seminar", "Room", "Places", ""]);
  });
});

test.describe("[S-04.03.08] Reset a test copy", () => {
  test("asking for the reset over the web changes nothing", async ({ driver }) => {
    await driver.openSite();
    const before = seededRows((await driver.readSeminarList()).rows);
    const answer = await driver.fetchAddress("/setup/reset.php");
    expect(answer.text).not.toContain("Database reset");
    await driver.openSite();
    expect(seededRows((await driver.readSeminarList()).rows)).toEqual(before);
  });
});

test.describe("[S-04.03.09] What the sample data contains", () => {
  test("loads the sample settings, accounts and a programme of past, today's and coming seminars with one full @smoke", async ({ driver }) => {
    await driver.openSite();
    const signedOut = await driver.readPage();
    expect(signedOut.siteName).toBe(SITE_NAME);
    expect(signedOut.footer).toBe("Questions about a seminar? Contact staffdev@example.org");
    const rows = seededRows((await driver.readSeminarList()).rows);
    expect(rows.map((r) => r.title)).toEqual([
      dataManagement.title,
      presenting.title,
      copyright.title,
      ethics.title,
      statistics.title,
      openAccess.title,
    ]);
    expect(rows.filter((r) => r.places === "Full").map((r) => r.title)).toEqual([ethics.title]);
    await driver.signInAs(sarah);
    expect((await driver.readPage()).userBox).toBe(signedInAs("Sarah Jones"));
  });
});

test.describe("[S-04.03.10] Files in the web root that are not pages", () => {
  test("answers Not Found for an address that is not a page", async ({ driver }) => {
    const answer = await driver.fetchAddress("/sem-1-e02e04-no-such-page");
    expect(answer.status).toBe(404);
    expect(answer.text).toMatch(/not found/i);
  });

  test("lists none of a folder's files at the folder's address", async ({ driver }) => {
    const answer = await driver.fetchAddress("/setup/");
    expect(answer.status).toBeGreaterThanOrEqual(400);
    expect(answer.text).not.toContain("schema.sql");
    expect(answer.text).not.toContain("reset.php");
  });

  test("shows none of the configuration file's values at its address", async ({ driver }) => {
    const answer = await driver.fetchAddress("/config.php");
    for (const secret of ["db_file", "seminars.db", "site_url", "max_login_attempts", "signup_close_hour"]) expect(answer.text).not.toContain(secret);
  });

  test("hands the database schema, the README and the page parts to anyone (legacy pin of B-21) @legacy-only", async ({ driver }) => {
    const schema = await driver.fetchAddress("/setup/schema.sql");
    expect(schema.status).toBe(200);
    expect(schema.text).toContain("CREATE TABLE accounts");
    const readme = await driver.fetchAddress("/README.txt");
    expect(readme.status).toBe(200);
    expect(readme.text).toContain("STAFF DEVELOPMENT SEMINARS");
    const footer = await driver.fetchAddress("/includes/footer.php");
    expect(footer.status).toBe(200);
    expect(footer.text).toContain("Questions about a seminar? Contact");
    const reset = await driver.fetchAddress("/setup/reset.php");
    expect(reset.text).toBe("Run from the command line.");
  });

  test("answers Not Found for the schema, the README, the page parts and the reset script @new-only", async ({ driver }) => {
    const answers: Record<string, number> = {};
    for (const address of ["/setup/schema.sql", "/README.txt", "/includes/footer.php", "/includes/header.php", "/setup/reset.php", "/config.php"]) {
      answers[address] = (await driver.fetchAddress(address)).status;
    }
    expect(answers).toEqual({
      "/setup/schema.sql": 404,
      "/README.txt": 404,
      "/includes/footer.php": 404,
      "/includes/header.php": 404,
      "/setup/reset.php": 404,
      "/config.php": 404,
    });
  });
});
