import type { Page } from "@playwright/test";
export class D {
  constructor(private page: Page) {}
  async startSignIn() { await this.page.route("**/login.php", (r) => r.fulfill({ body: "Sign in" })); }
}
