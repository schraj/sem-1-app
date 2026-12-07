import type { Page } from "@playwright/test";

/** A seeded account (the sample data both applications load; e2e/README.md says which spec file uses which). */
export type Account = { email: string; password: string; name: string };

/** A form field as a person sees it: its label, its kind (text, password, textarea, …) and what it holds. */
export type Field = { label: string; kind: string; value: string };

/**
 * A page as a person reads it. Texts are trimmed with runs of white space made one space; nothing is translated.
 * `blocks` are the paragraphs (and similar blocks) of the page's main part, in order, without the heading, the
 * seminar table and the form's fields.
 */
export type PageView = {
  /** The browser title. */
  title: string;
  /** The site name at the top of the page, and whether it is a link to the seminar list. */
  siteName: string;
  siteNameLinksToList: boolean;
  /** What the top of the page says about signing in ("Signed in as Anna Berg | Sign out", or "Sign in"). */
  userBox: string;
  heading: string;
  blocks: string[];
  /** Texts of the links in the main part, in order. */
  links: string[];
  /** Labels of the buttons in the main part, in order. */
  buttons: string[];
  fields: Field[];
  /** The text at the foot of the page. */
  footer: string;
};

/** One row of the seminar list, cell by cell as shown; `link` is the text of the row's link ("" when none). */
export type SeminarRow = { date: string; time: string; title: string; room: string; places: string; link: string };

export type SeminarList = { heading: string; columns: string[]; rows: SeminarRow[]; blocks: string[] };

/** A mail as the mail catcher received it. */
export type Mail = {
  /** Addresses on the To line, as written there. */
  to: string;
  from: string;
  subject: string;
  /** The body as text, line endings as received. */
  body: string;
  /** The header names the message carries, as received (lower-cased), in order. */
  headerNames: string[];
  /** The headers as received, in order: each name lower-cased, with its value (folded lines joined). */
  headers: Array<readonly [name: string, value: string]>;
  /** The full message as received. */
  raw: string;
};

/**
 * The mailbox as it was at one moment: the mails the mail catcher held then. Mails are read "after a mark" by leaving
 * out the ones it lists, never by comparing clocks: the mail catcher's clock and the test runner's may differ.
 */
export type MailMark = { readonly ids: ReadonlySet<string> };

/**
 * What a person does and reads, shared by both applications. Each driver does it on its own application as a user
 * would. Drivers navigate, fill in and read; they never assert, never retry, and never translate one application's
 * output into the other's. Methods are named for what the person is trying to do, not for one application's pages.
 */
export interface Driver {
  // --- Going places --------------------------------------------------------------------------------------------------
  /** Opens the site at its own address, as typing it into the browser would. */
  openSite(): Promise<void>;
  /** Opens the sign-in form, as following "Sign in" at the top of the page would. */
  startSignIn(): Promise<void>;
  /** Opens the sign-in form at its address carrying a destination, as a link with one would. */
  openSignInWithDestination(destination: string): Promise<void>;
  /** From the seminar list, follows the "Sign up" link of the seminar with this title. */
  chooseSeminar(title: string): Promise<void>;
  /** Opens the booking page of a seminar by typing its address with this seminar number (any text, as typed). */
  openBookingPageByNumber(number: string): Promise<void>;
  /** Opens an address as given, such as a link from a mail. */
  openAddress(address: string): Promise<void>;
  /**
   * Opens a page by a bookmark kept from legacy: this path on the site, as typed (the same path on either
   * application), and nothing more; the page shown is whatever the site answers.
   */
  openOldBookmark(path: string): Promise<void>;
  /** Follows the link with this text in the main part of the page ("Back to the list"). */
  followLink(text: string): Promise<void>;
  /** Reloads the page once it has finished loading, and accepts re-sending a form if the browser asks. */
  reloadPage(): Promise<void>;
  /**
   * Opens an address in a new tab of the same browser, as a person who opens a link a second time, and goes on in that
   * tab: every later action and reading is in it until returnToFirstTab().
   */
  openAddressInAnotherTab(address: string): Promise<void>;
  /** Goes back to the first tab, showing the page as it was left there (not reloaded). */
  returnToFirstTab(): Promise<void>;

  // --- Signing in and out --------------------------------------------------------------------------------------------
  /** On the sign-in form now shown, types this email address and password and submits. */
  submitSignIn(email: string, password: string): Promise<void>;
  /** Signs in as this account from the top of the page, ending on whatever page signing in leads to. */
  signInAs(account: Account): Promise<void>;
  /** Signs out with the link at the top of the page. */
  signOut(): Promise<void>;
  /** The browser forgets its sign-in, as when the session ends or is closed: every cookie of the site is dropped. */
  loseSession(): Promise<void>;

  // --- Booking and cancelling ----------------------------------------------------------------------------------------
  /** On the booking page now shown, types the dietary note (may be empty) and presses "Sign up". */
  submitBooking(dietary: string): Promise<void>;
  /** On the cancel page now shown, presses "Yes, cancel my place". */
  confirmCancellation(): Promise<void>;

  // --- Reading -------------------------------------------------------------------------------------------------------
  readPage(): Promise<PageView>;
  /** Reads the seminar list now shown (rows empty when the page has no table). */
  readSeminarList(): Promise<SeminarList>;
  /** Notes which mails the mail catcher holds now, so that later reads can leave them out. */
  markMailbox(): Promise<MailMark>;
  /** The mails to this address that the mail catcher received after the mark (those not in it), oldest first. */
  readMailsTo(email: string, after: MailMark): Promise<Mail[]>;

  // --- Cancel links and addresses fetched directly -------------------------------------------------------------------
  /**
   * Opens the cancel page by typing a cancel link whose booking reference is this text (any text, as typed), as a
   * person does with a link copied wrongly or kept from an old mail. It reaches the cancel page without a booking.
   */
  openCancelLinkFor(reference: string): Promise<void>;
  /**
   * What anyone gets by asking for this address directly, as a browser does when the answer is a file to download
   * rather than a page to read (a .sql or .txt file in the web root): the status the server answers with and the
   * text it sends. Used where the point is what the server hands out, which a page reader cannot see (a download).
   */
  fetchAddress(address: string): Promise<Fetched>;
  // --- Other sites, destinations and the address bar -----------------------------------------------------------------
  /**
   * An address on another site that this browser can open: a plain page of the mail catcher, the only other host the
   * test browser reaches. For destinations that lead off the site and for pages "another site" shows.
   */
  addressOnAnotherSite(): string;
  /** The address the browser's address bar shows now. */
  readAddress(): Promise<string>;
  /** Opens the sign-in form at its address carrying a destination sent as a list of one item, as a crafted link would. */
  openSignInWithDestinationList(destination: string): Promise<void>;
  /** Another site's page holds a link to this site's "Sign out" (as shown at the top of the page now); the person follows it. */
  signOutFromAnotherSite(): Promise<void>;
  /**
   * A page on another site of the same host leaves a cookie named next, holding this destination, for the whole host
   * (cookies do not keep ports apart); the browser stays on that page.
   */
  anotherSiteLeavesDestinationCookie(destination: string): Promise<void>;
  // --- Forms sent from another site ----------------------------------------------------------------------------------
  /**
   * Another site, open in the same browser, sends a copy of the form now shown in the main part of the page (the
   * booking form or the cancel form) with the same fields and values, these texts typed into the fields with these
   * labels first, as a forged page would; the person presses its button and the browser shows what the site answers.
   * The other site is addressOnAnotherSite().
   */
  sendFormFromAnotherSite(texts?: Record<string, string>): Promise<void>;
  // --- Stylesheets and images ----------------------------------------------------------------------------------------
  /**
   * The stylesheets and images the page now shown asked for that did not load (the request failed, or the server
   * answered with an error status), by address; empty when all loaded. A person sees these as a page without its
   * styling or with a broken picture. One already loaded by an earlier page and taken from the browser's cache is not
   * asked for again.
   */
  readBrokenStylesheetsAndImages(): Promise<string[]>;
  /**
   * What went wrong in the browser on every page this driver has opened so far, one line each: an error the page's
   * scripts logged or did not catch, a content security policy refusal (the browser logs it as an error), and any
   * request a page's script made to a server (fetch, XHR, event source, web socket) rather than the browser loading a
   * page, a stylesheet, a script or an image. Empty when nothing did. A document answered with an error status is not
   * counted here: the page itself says so.
   */
  readPageProblems(): Promise<string[]>;
  /** The security headers of the page now shown, as the server sent them with it; null for a header it did not send. */
  readPageSecurityHeaders(): Promise<PageSecurityHeaders>;
}

/** The headers by which a page tells the browser what it may load, whether it may be framed, and not to guess types. */
export type PageSecurityHeaders = { contentSecurityPolicy: string | null; frameOptions: string | null; contentTypeOptions: string | null };

/** What the server answered for one address asked for directly: its status and the text of the answer. */
export type Fetched = { status: number; text: string };

export type DriverClass = new (page: Page, mailURL: string) => Driver;
