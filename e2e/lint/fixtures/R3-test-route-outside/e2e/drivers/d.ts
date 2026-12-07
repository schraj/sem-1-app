import type { Page } from "@playwright/test";
export class D {
  constructor(private page: Page) {}
  async listSeminars() { await this.page.request.get("/__test/seminars"); }
}
