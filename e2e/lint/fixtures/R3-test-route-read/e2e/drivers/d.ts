import type { Page } from "@playwright/test";
export class D {
  constructor(private page: Page) {}
  async givenSeminar() { const r = await this.page.request.post("/__test/seminars", { data: {} }); return r.json(); }
}
