import { test, expect } from "../fixtures";

test.describe("[S-01.01.10] The sign-in form", () => {
  test("is headed Sign in and asks for an email address and a hidden password @smoke", async ({ driver }) => {
    await driver.openSite();
    await driver.startSignIn();
    const page = await driver.readPage();
    expect(page.heading).toBe("Sign in");
    expect(page.fields.map(({ label, kind }) => ({ label, kind }))).toEqual([
      { label: "Email address", kind: "text" },
      { label: "Password", kind: "password" },
    ]);
  });
});
