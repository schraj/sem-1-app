import type { Page } from "@playwright/test";
import { WebDriver } from "./web";

/** Legacy: PHP pages; the header is #top, the page's own part #main, the footer #footer. */
export class LegacyDriver extends WebDriver {
  constructor(page: Page, mailURL: string) {
    super(page, mailURL, {
      regions: { header: "#top", userBox: "#top .userbox", siteName: "#top a.sitename", main: "#main", footer: "#footer" },
      bookingAddress: (number) => `/signup.php?id=${encodeURIComponent(number)}`,
      signInAddress: (destination) => `/login.php?next=${encodeURIComponent(destination)}`,
      // --- added for e02e04 ---
      cancelAddress: (reference) => `/cancel.php?id=${encodeURIComponent(reference)}`,
      // --- added for e01 ---
      signInAddressWithDestinationList: (destination) => `/login.php?next[]=${encodeURIComponent(destination)}`,
    });
  }
}
