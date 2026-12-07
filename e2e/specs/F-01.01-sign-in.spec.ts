import { test, expect } from "../fixtures";

test.describe("[S-01.01.10] The sign-in form", () => {
  test("is headed Sign in and asks for an email address and a hidden password @smoke", async ({ driver }) => {
    await driver.startSignIn();
    expect(await driver.readSignInForm()).toEqual({
      heading: "Sign in",
      fields: [
        { label: "Email address", kind: "text" },
        { label: "Password", kind: "password" },
      ],
    });
  });
});
