import { test } from "../fixtures";
test.describe("The sign-in form", () => {
  test("reads", async ({ driver }) => { await driver.startSignIn(); });
});
