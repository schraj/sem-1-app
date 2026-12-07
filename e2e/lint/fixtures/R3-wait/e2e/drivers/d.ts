import type { Page } from "@playwright/test";
export class D {
  constructor(private page: Page) {}
  async startSignIn() { await this.page.goto("/"); await this.page.waitForTimeout(500); }
}
