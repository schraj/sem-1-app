import { test, expect, accountsFor, SEMINARS, SITE_NAME, signedInAs, seededRows } from "../fixtures";

// F-04.03 Every page and failure. Account: sarah.
const { sarah } = accountsFor["F-04.03"];

const { dataManagement, presenting, copyright, ethics, statistics, openAccess } = SEMINARS;

test.describe("[S-04.03.03] Page title format", { tag: ["@A25", "@QR-12"] }, () => {
  test("titles each page '<page title> - <site name>': Seminars, Sign in, Sign up and Cancel", async ({ driver }) => {
    const titles: string[] = [];
    await driver.openSite();
    titles.push((await driver.readPage()).title);
    await driver.startSignIn();
    titles.push((await driver.readPage()).title);
    await driver.openCancelLinkFor("0");
    titles.push((await driver.readPage()).title);
    await driver.signInAs(sarah);
    await driver.chooseSeminar(statistics.title);
    titles.push((await driver.readPage()).title);
    expect(titles).toEqual([`Seminars - ${SITE_NAME}`, `Sign in - ${SITE_NAME}`, `Cancel - ${SITE_NAME}`, `Sign up - ${SITE_NAME}`]);
  });

  test("keeps the title 'Sign up' when the booking page says booking has closed", async ({ driver }) => {
    await driver.signInAs(sarah);
    await driver.openSite();
    await driver.chooseSeminar(dataManagement.title);
    const page = await driver.readPage();
    expect(page.blocks).toContain("Sign-up for this seminar has closed.");
    expect(page.title).toBe(`Sign up - ${SITE_NAME}`);
  });

  test("keeps the title 'Cancel' when the cancel page says the booking could not be found", async ({ driver }) => {
    await driver.openCancelLinkFor("0");
    const page = await driver.readPage();
    expect(page.blocks).toContain("This booking could not be found, or it has already been cancelled.");
    expect(page.title).toBe(`Cancel - ${SITE_NAME}`);
  });
});

test.describe("[S-04.03.04] What every response carries", () => {
  // Every test also ends with the same check of the pages it opened (e2e/fixtures.ts); this one opens each kind of page.
  test("no page shows a script error or a refused resource, and no page's script asks the server for anything: the list, the sign-in form, a failed sign-in, a booking form, a closed booking page, the cancel page and an unknown address", { tag: ["@A31"] }, async ({ driver }) => {
    await driver.openSite();
    await driver.startSignIn();
    await driver.submitSignIn("sem-1-g3-nobody@example.org", "sem-1-g3-wrong");
    await driver.signInAs(sarah);
    await driver.chooseSeminar(copyright.title);
    await driver.openSite();
    await driver.chooseSeminar(dataManagement.title);
    await driver.openCancelLinkFor("0");
    await driver.openAddress("/sem-1-g3-no-such-page");
    await driver.openSite();
    await driver.signOut();
    expect(await driver.readPageProblems()).toEqual([]);
  });

  test("every page carries a content security policy and forbids framing and content sniffing: the list, the sign-in form, a booking form, the cancel page and an unknown address @new-only", { tag: ["@A18", "@QR-20"] }, async ({ driver }) => {
    const seen: Array<[string, unknown]> = [];
    const read = async (name: string) => {
      const h = await driver.readPageSecurityHeaders();
      seen.push([name, {
        policy: /default-src 'self'/.test(h.contentSecurityPolicy ?? "") && /frame-ancestors 'none'/.test(h.contentSecurityPolicy ?? ""),
        frameOptions: h.frameOptions,
        contentTypeOptions: h.contentTypeOptions,
      }]);
    };
    await driver.openSite();
    await read("the list");
    await driver.startSignIn();
    await read("the sign-in form");
    await driver.signInAs(sarah);
    await read("the list, signed in");
    await driver.chooseSeminar(copyright.title);
    await read("a booking form");
    await driver.openCancelLinkFor("0");
    await read("the cancel page");
    await driver.openAddress("/sem-1-g3-no-such-page");
    await read("an unknown address");
    expect(seen).toEqual(seen.map(([name]) => [name, { policy: true, frameOptions: "DENY", contentTypeOptions: "nosniff" }]));
  });
});

test.describe("[S-04.03.06] Meaning is carried by words, not only colour", () => {
  test("says 'Full' in words for a full seminar and '<n> left' otherwise", async ({ driver }) => {
    await driver.openSite();
    const places = seededRows((await driver.readSeminarList()).rows).map((r) => r.places);
    expect(places).toContain("Full");
    for (const p of places) expect(p).toMatch(/^(Full|\d+ left)$/);
  });

  test("the site icon answers at the browser's default icon address @new-only", { tag: ["@A30", "@QR-23"] }, async ({ driver }) => {
    const icon = await driver.fetchAddress("/favicon.ico");
    expect(icon.status).toBe(200);
  });

  test("says in words that booking has closed, and gives the closing note in words on the booking form", async ({ driver }) => {
    await driver.signInAs(sarah);
    await driver.openSite();
    await driver.chooseSeminar(dataManagement.title);
    expect((await driver.readPage()).blocks).toContain("Sign-up for this seminar has closed.");
    await driver.openSite();
    await driver.chooseSeminar(copyright.title);
    expect((await driver.readPage()).blocks).toContain("Sign-up closes at 17:00 the day before.");
  });

  test("says in words that a cancel link matches no booking", async ({ driver }) => {
    await driver.openCancelLinkFor("0");
    expect((await driver.readPage()).blocks).toContain("This booking could not be found, or it has already been cancelled.");
  });

  test("every page loads its stylesheets and images: the list, the sign-in form, the cancel page, a booking form and a closed booking page", { tag: ["@A30", "@QR-23"] }, async ({ driver }) => {
    const broken: Array<[string, string[]]> = [];
    await driver.openSite();
    broken.push(["the list, signed out", await driver.readBrokenStylesheetsAndImages()]);
    await driver.startSignIn();
    broken.push(["the sign-in form", await driver.readBrokenStylesheetsAndImages()]);
    await driver.openCancelLinkFor("0");
    broken.push(["the cancel page", await driver.readBrokenStylesheetsAndImages()]);
    await driver.signInAs(sarah);
    broken.push(["the list, signed in", await driver.readBrokenStylesheetsAndImages()]);
    await driver.chooseSeminar(copyright.title);
    broken.push(["a booking form", await driver.readBrokenStylesheetsAndImages()]);
    await driver.openSite();
    await driver.chooseSeminar(dataManagement.title);
    broken.push(["a closed booking page", await driver.readBrokenStylesheetsAndImages()]);
    expect(broken).toEqual(broken.map(([name]) => [name, []]));
  });
});

test.describe("[S-04.03.07] Accessibility as the pages have it", { tag: ["@A25", "@QR-12"] }, () => {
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

  test("labels the dietary needs field with visible text and the button with its action", async ({ driver }) => {
    await driver.signInAs(sarah);
    await driver.openSite();
    await driver.chooseSeminar(openAccess.title);
    const page = await driver.readPage();
    expect(page.fields.map(({ label, kind }) => ({ label, kind }))).toEqual([{ label: "Dietary needs (optional)", kind: "textarea" }]);
    expect(page.buttons).toEqual(["Sign up"]);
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
