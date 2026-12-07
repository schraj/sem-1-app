import { test, expect } from "../fixtures";
test.describe("[S-01.01.10] The sign-in form", () => {
  test("reads the form", async ({ driver }) => {
    expect(await driver.readSignInForm()).toBeTruthy();
  });
});
