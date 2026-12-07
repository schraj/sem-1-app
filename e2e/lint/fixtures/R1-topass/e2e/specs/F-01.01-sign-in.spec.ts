import { test, expect } from "../fixtures";
test.describe("[S-01.01.10] The sign-in form", () => {
  test("reads", async ({ driver }) => { await expect(async () => driver.startSignIn()).toPass(); });
});
