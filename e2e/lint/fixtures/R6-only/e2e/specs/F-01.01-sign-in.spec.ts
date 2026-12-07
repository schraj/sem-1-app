import { test } from "../fixtures";
test.describe("[S-01.01.10] The sign-in form", () => {
  test.only("reads", async ({ driver }) => { await driver.startSignIn(); });
});
