import { test } from "../fixtures";
test.describe("[S-01.01.10] The sign-in form", () => {
  test.describe.configure({ retries: 1 });
  test("reads", async ({ driver }) => { await driver.startSignIn(); });
});
