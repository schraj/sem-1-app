import { test } from "../fixtures";
test.describe("[S-01.01.10] The sign-in form", () => {
  test("reads", async ({ driver }, testInfo) => { if (testInfo.project.name === "new") await driver.startSignIn(); });
});
