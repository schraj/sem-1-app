import { test, expect, accountsFor, SEMINARS, SITE_NAME } from "../fixtures";

const { sarah } = accountsFor["F-04.03"];

const { dataManagement, copyright, statistics, openAccess } = SEMINARS;

test.describe("[S-04.03.03] Page title format", () => {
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

test.describe("[S-04.03.06] Meaning is carried by words, not only colour", () => {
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

  test("every page loads its stylesheets and images: the list, the sign-in form, the cancel page, a booking form and a closed booking page", async ({ driver }) => {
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

test.describe("[S-04.03.07] Accessibility as the pages have it", () => {
  test("labels the dietary needs field with visible text and the button with its action", async ({ driver }) => {
    await driver.signInAs(sarah);
    await driver.openSite();
    await driver.chooseSeminar(openAccess.title);
    const page = await driver.readPage();
    expect(page.fields.map(({ label, kind }) => ({ label, kind }))).toEqual([{ label: "Dietary needs (optional)", kind: "textarea" }]);
    expect(page.buttons).toEqual(["Sign up"]);
  });
});
