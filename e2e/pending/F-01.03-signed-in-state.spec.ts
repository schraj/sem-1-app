import { test, expect, accountsFor, uniq } from "../fixtures";

// F-01.03 Signed-in state shown on every page. Account: li. A test that books does so on Copyright for Teaching
// (open, 30 places, no seeded booking of li's) and cancels every booking mailed to li since it began through the
// mailed link before it ends, so the places shown stay as seeded.
const { li } = accountsFor["F-01.03"];

const LIST = "Upcoming seminars";
const SEMINAR = "Copyright for Teaching";
const HELP = "Forgotten your password? Please email staffdev@example.org.";
const signedIn = `Signed in as ${li.name} | Sign out`;

type TestDriver = Parameters<Parameters<typeof test>[2]>[0]["driver"];

/** The link a confirmation mail gives for cancelling (the one address in its body). */
const cancelLink = (body: string) => body.match(/https?:\/\/\S+/)?.[0];

/** Cancels, through its mailed link, every booking mailed to li since `since` that is not cancelled yet. */
async function cancelMailedBookings(driver: TestDriver, since: Date) {
  for (const mail of await driver.readMailsTo(li.email, since)) {
    const link = cancelLink(mail.body);
    if (!link) continue;
    await driver.openAddress(link);
    if ((await driver.readPage()).buttons.includes("Yes, cancel my place")) await driver.confirmCancellation();
  }
}

/** Places shown for the seminar on the list now shown. */
async function placesOf(driver: TestDriver, title: string) {
  return (await driver.readSeminarList()).rows.find((r) => r.title === title)?.places;
}

test.describe("[S-01.03.01] Every page shows who is signed in", () => {
  test("the list, a booking form and the sign-in form each show Signed in as <name> | Sign out @smoke", async ({ driver }) => {
    await driver.signInAs(li);
    expect((await driver.readPage()).userBox).toBe(signedIn);
    await driver.chooseSeminar(SEMINAR);
    expect((await driver.readPage()).userBox).toBe(signedIn);
    await driver.openSignInWithDestination("/");
    expect((await driver.readPage()).userBox).toBe(signedIn);
  });

  test("the booking result and the cancel pages show it too", async ({ driver }) => {
    const since = new Date();
    try {
      await driver.signInAs(li);
      await driver.chooseSeminar(SEMINAR);
      await driver.submitBooking(uniq("e01"));
      expect((await driver.readPage()).userBox).toBe(signedIn);
      const [mail] = await driver.readMailsTo(li.email, since);
      const link = cancelLink(mail?.body ?? "");
      expect(link).toBeTruthy();
      await driver.openAddress(link!);
      const question = await driver.readPage();
      expect(question.buttons).toEqual(["Yes, cancel my place"]);
      expect(question.userBox).toBe(signedIn);
      await driver.confirmCancellation();
      const done = await driver.readPage();
      expect(done.blocks).toContain(`Your place at ${SEMINAR} has been cancelled. Thank you for letting us know.`);
      expect(done.userBox).toBe(signedIn);
    } finally {
      await cancelMailedBookings(driver, since);
    }
  });

  test("a person not signed in sees Sign in, which leads to sign-in and then to the seminar list", async ({ driver }) => {
    await driver.openSite();
    expect((await driver.readPage()).userBox).toBe("Sign in");
    await driver.startSignIn();
    expect((await driver.readPage()).heading).toBe("Sign in");
    await driver.submitSignIn(li.email, li.password);
    const page = await driver.readPage();
    expect(page.heading).toBe(LIST);
    expect(page.userBox).toBe(signedIn);
  });
});

test.describe("[S-01.03.02] Booking requires sign-in and returns to the seminar", () => {
  test("the seminar list and the sign-in form open without sign-in", async ({ driver }) => {
    await driver.openSite();
    const list = await driver.readSeminarList();
    expect(list.heading).toBe(LIST);
    expect(list.rows.map((r) => r.title)).toContain(SEMINAR);
    await driver.startSignIn();
    const page = await driver.readPage();
    expect(page.heading).toBe("Sign in");
    expect(page.userBox).toBe("Sign in");
  });

  test("the cancel page opens and cancels without sign-in", async ({ driver }) => {
    const since = new Date();
    try {
      await driver.signInAs(li);
      await driver.chooseSeminar(SEMINAR);
      await driver.submitBooking(uniq("e01"));
      await driver.signOut();
      const [mail] = await driver.readMailsTo(li.email, since);
      const link = cancelLink(mail?.body ?? "");
      expect(link).toBeTruthy();
      await driver.openAddress(link!);
      const question = await driver.readPage();
      expect(question.heading).toBe("Cancel a place");
      expect(question.buttons).toEqual(["Yes, cancel my place"]);
      expect(question.userBox).toBe("Sign in");
      await driver.confirmCancellation();
      const done = await driver.readPage();
      expect(done.blocks).toContain(`Your place at ${SEMINAR} has been cancelled. Thank you for letting us know.`);
      expect(done.userBox).toBe("Sign in");
    } finally {
      await cancelMailedBookings(driver, since);
    }
  });

  test("opening a seminar's booking form without sign-in asks for sign-in with no explanation, then arrives at that form", async ({ driver }) => {
    await driver.openSite();
    await driver.chooseSeminar(SEMINAR);
    const signIn = await driver.readPage();
    expect(signIn.heading).toBe("Sign in");
    expect(signIn.blocks).toEqual([HELP]);
    expect(signIn.userBox).toBe("Sign in");
    await driver.submitSignIn(li.email, li.password);
    const page = await driver.readPage();
    expect(page.heading).toBe(SEMINAR);
    expect(page.blocks).toContain(`Name: ${li.name}`);
    expect(page.buttons).toEqual(["Sign up"]);
    expect(page.userBox).toBe(signedIn);
  });

  test("a booking sent without a signed-in session books nothing, sends no mail, and asks for sign-in", async ({ driver }) => {
    const since = new Date();
    try {
      await driver.signInAs(li);
      const placesBefore = await placesOf(driver, SEMINAR);
      await driver.chooseSeminar(SEMINAR);
      await driver.loseSession();
      await driver.submitBooking(uniq("e01"));
      const page = await driver.readPage();
      expect(page.heading).toBe("Sign in");
      expect(page.userBox).toBe("Sign in");
      expect(await driver.readMailsTo(li.email, since)).toEqual([]);
      await driver.openSite();
      expect(await placesOf(driver, SEMINAR)).toBe(placesBefore);
    } finally {
      await cancelMailedBookings(driver, since);
    }
  });
});

test.describe("[S-01.03.03] A booking sent after the sign-in has ended loses the seminar", () => {
  test("after signing in again the person arrives at the list, not the booking form, and nothing is booked", async ({ driver }) => {
    const since = new Date();
    try {
      await driver.signInAs(li);
      const placesBefore = await placesOf(driver, SEMINAR);
      await driver.chooseSeminar(SEMINAR);
      await driver.loseSession();
      await driver.submitBooking(uniq("e01"));
      expect((await driver.readPage()).heading).toBe("Sign in");
      await driver.submitSignIn(li.email, li.password);
      const list = await driver.readSeminarList();
      expect(list.heading).toBe(LIST);
      expect((await driver.readPage()).userBox).toBe(signedIn);
      expect(await placesOf(driver, SEMINAR)).toBe(placesBefore);
      expect(await driver.readMailsTo(li.email, since)).toEqual([]);
    } finally {
      await cancelMailedBookings(driver, since);
    }
  });

  test("what was typed is lost: choosing the seminar again shows an empty form", async ({ driver }) => {
    const since = new Date();
    try {
      await driver.signInAs(li);
      await driver.chooseSeminar(SEMINAR);
      await driver.loseSession();
      await driver.submitBooking(uniq("e01"));
      await driver.submitSignIn(li.email, li.password);
      await driver.chooseSeminar(SEMINAR);
      const page = await driver.readPage();
      expect(page.heading).toBe(SEMINAR);
      expect(page.fields).toEqual([{ label: "Dietary needs (optional)", kind: "textarea", value: "" }]);
    } finally {
      await cancelMailedBookings(driver, since);
    }
  });
});
