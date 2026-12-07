import type { Page } from "@playwright/test";
import { WebDriver } from "./web";

/**
 * The new application: one React Router document; the header is body > header, the page's own part main, the
 * footer body > footer (docs/system-design.md section 7). Addresses as section 6.1.
 */
export class NewDriver extends WebDriver {
  constructor(page: Page, mailURL: string) {
    super(page, mailURL, {
      regions: { header: "body > header", userBox: "body > header nav > ul:last-child", siteName: "body > header nav > ul:first-child a", main: "main", footer: "body > footer" },
      bookingAddress: (number) => `/seminars/${encodeURIComponent(number)}`,
      signInAddress: (destination) => `/sign-in?next=${encodeURIComponent(destination)}`,
      // --- added for e02e04 ---
      cancelAddress: (reference) => `/cancel?token=${encodeURIComponent(reference)}`,
      // --- added for e01 ---
      signInAddressWithDestinationList: (destination) => `/sign-in?next[]=${encodeURIComponent(destination)}`,
    });
  }
}
