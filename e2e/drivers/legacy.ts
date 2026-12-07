import type { Page } from "@playwright/test";
import type { Account, Driver, SignInForm } from "./driver";
import { readLabelledForm } from "./read";
import { settleFromNow } from "./settle";

export class LegacyDriver implements Driver {
  constructor(private page: Page, private accounts: Record<string, Account>, private mailURL: string) {}

  async startSignIn() {
    await this.page.goto("/");
    await this.page.getByRole("link", { name: "Sign in", exact: true }).click();
    await settleFromNow(this.page);
  }

  readSignInForm(): Promise<SignInForm> {
    return readLabelledForm(this.page);
  }
}
