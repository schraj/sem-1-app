import { test } from "../fixtures";
test.describe("[S-02.01.01] See which seminars are coming up", () => {
  test("reads", async ({ driver }) => { await driver.startSignIn(); });
});
