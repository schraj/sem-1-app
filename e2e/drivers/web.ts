import type { ConsoleMessage, Page, Request, Response } from "@playwright/test";
import type { Account, Driver, Fetched, Mail, MailMark, PageSecurityHeaders, PageView, SeminarList } from "./driver";
import { markMailbox, readMailsTo, readPage, readSeminarList, type Regions } from "./read";
import { settle } from "./settle";

/** What differs between the two applications for a driver: where things are on the page and two addresses. */
export type Site = {
  regions: Regions;
  /** The address of a seminar's booking page, with the seminar number as typed. */
  bookingAddress(number: string): string;
  /** The address of the sign-in form carrying a destination. */
  signInAddress(destination: string): string;
  // --- Cancel links and addresses fetched directly -------------------------------------------------------------------
  /** The address a cancel link has, with the booking reference as typed. */
  cancelAddress(reference: string): string;
  // --- Other sites, destinations and the address bar -----------------------------------------------------------------
  /** The address of the sign-in form carrying a destination sent as a list of one item (`next[]=`). */
  signInAddressWithDestinationList(destination: string): string;
};

/**
 * Does on one application what a person does: every action is a click, a typed text or an address, followed by the
 * one shared wait (settle.ts). The two drivers differ only in their Site.
 */
export class WebDriver implements Driver {
  constructor(private page: Page, private mailURL: string, private site: Site) {
    this.tabs = [page];
    this.watch(page);
  }

  /** Watches a tab for its whole life, whatever action is running (readPageProblems, readPageSecurityHeaders). */
  private watch(page: Page) {
    page.on("console", (m) => { if (m.type() === "error" && !this.isDocumentStatus(m)) this.problems.push(`console error: ${m.text()}`); });
    page.on("pageerror", (e) => this.problems.push(`uncaught: ${e.message}`));
    page.on("request", (r) => {
      if (SCRIPT_REQUESTS.has(r.resourceType())) this.problems.push(`script request: ${r.method()} ${r.url()}`);
      if (r.isNavigationRequest() && r.frame() === page.mainFrame()) this.documents.add(r.url());
    });
    page.on("websocket", (w) => this.problems.push(`script request: web socket ${w.url()}`));
    page.on("response", (r) => { if (r.request().isNavigationRequest() && r.frame() === page.mainFrame()) this.shown.set(page, r); });
  }

  /** The browser's tabs this driver opened, the first one first; `page` is the one in use. */
  private tabs: Page[];
  private problems: string[] = [];
  /** The addresses the browser opened as pages: their own error status is logged by the browser, not by a script. */
  private documents = new Set<string>();
  /** The last answer each tab took as its page (after any redirect). */
  private shown = new Map<Page, Response>();

  private isDocumentStatus(m: ConsoleMessage) {
    return m.text().startsWith("Failed to load resource: the server responded with a status of") && this.documents.has(m.location().url);
  }

  /** The stylesheet and image requests of the last action that did not load: each settles to its address, or null. */
  private broken: Array<Promise<string | null>> = [];

  /** Runs one action and waits for the page it leads to, counting the requests it starts. */
  private async act(action: () => Promise<unknown>) {
    let pending = 0;
    this.broken = [];
    const look = (r: Request) => r.resourceType() === "stylesheet" || r.resourceType() === "image";
    const up = () => { pending++; };
    const finished = (r: Request) => {
      pending--;
      if (look(r)) this.broken.push(r.response().then((res) => (res === null || res.status() >= 400 ? r.url() : null)));
    };
    const failed = (r: Request) => {
      pending--;
      if (look(r)) this.broken.push(Promise.resolve(r.url()));
    };
    this.page.on("request", up); this.page.on("requestfinished", finished); this.page.on("requestfailed", failed);
    try {
      await action();
      await settle(this.page, () => pending);
    } finally {
      this.page.off("request", up); this.page.off("requestfinished", finished); this.page.off("requestfailed", failed);
    }
  }

  private get main() { return this.page.locator(this.site.regions.main); }

  openSite() { return this.act(() => this.page.goto("/")); }
  startSignIn() {
    return this.act(() => this.page.locator(this.site.regions.userBox).getByRole("link", { name: "Sign in", exact: true }).click());
  }
  openSignInWithDestination(destination: string) { return this.act(() => this.page.goto(this.site.signInAddress(destination))); }
  chooseSeminar(title: string) {
    return this.act(() =>
      this.main.getByRole("row").filter({ has: this.page.getByRole("cell", { name: title, exact: true }) })
        .getByRole("link", { name: "Sign up", exact: true }).click(),
    );
  }
  openBookingPageByNumber(number: string) { return this.act(() => this.page.goto(this.site.bookingAddress(number))); }
  openAddress(address: string) { return this.act(() => this.page.goto(address)); }
  openOldBookmark(path: string) { return this.act(() => this.page.goto(path)); }
  followLink(text: string) { return this.act(() => this.main.getByRole("link", { name: text, exact: true }).click()); }
  reloadPage() { return this.act(() => this.page.reload()); }
  async openAddressInAnotherTab(address: string) {
    const tab = await this.page.context().newPage();
    this.watch(tab);
    this.tabs.push(tab);
    this.page = tab;
    await this.openAddress(address);
  }
  async returnToFirstTab() {
    this.page = this.tabs[0]!;
    await this.page.bringToFront();
  }

  async submitSignIn(email: string, password: string) {
    await this.main.getByLabel("Email address").fill(email);
    await this.main.getByLabel("Password").fill(password);
    await this.act(() => this.main.getByRole("button", { name: "Sign in", exact: true }).click());
  }
  async signInAs(account: Account) {
    await this.openSite();
    await this.startSignIn();
    await this.submitSignIn(account.email, account.password);
  }
  signOut() {
    return this.act(() => this.page.locator(this.site.regions.userBox).getByRole("link", { name: "Sign out", exact: true }).click());
  }
  async loseSession() { await this.page.context().clearCookies(); }

  async submitBooking(dietary: string) {
    await this.main.getByLabel("Dietary needs (optional)").fill(dietary);
    await this.act(() => this.main.getByRole("button", { name: "Sign up", exact: true }).click());
  }
  confirmCancellation() {
    return this.act(() => this.main.getByRole("button", { name: "Yes, cancel my place", exact: true }).click());
  }

  readPage(): Promise<PageView> { return readPage(this.page, this.site.regions); }
  readSeminarList(): Promise<SeminarList> { return readSeminarList(this.page, this.site.regions); }
  markMailbox(): Promise<MailMark> { return markMailbox(this.page.request, this.mailURL); }
  readMailsTo(email: string, after: MailMark): Promise<Mail[]> { return readMailsTo(this.page.request, this.mailURL, email, after); }

  // --- Cancel links and addresses fetched directly -------------------------------------------------------------------
  openCancelLinkFor(reference: string) { return this.act(() => this.page.goto(this.site.cancelAddress(reference))); }
  async fetchAddress(address: string): Promise<Fetched> {
    // The browser's own request context: same cookies, same address resolution; nothing is intercepted or rewritten.
    const response = await this.page.request.get(address);
    return { status: response.status(), text: await response.text() };
  }

  // --- Other sites, destinations and the address bar -----------------------------------------------------------------
  /** The mail catcher's health page: an empty page on another origin, with no scripts of its own. */
  addressOnAnotherSite() { return `${new URL(this.mailURL).origin}/livez`; }
  async readAddress() { return this.page.url(); }
  openSignInWithDestinationList(destination: string) {
    return this.act(() => this.page.goto(this.site.signInAddressWithDestinationList(destination)));
  }
  async signOutFromAnotherSite() {
    const href = await this.page.locator(this.site.regions.userBox).getByRole("link", { name: "Sign out", exact: true })
      .evaluate((a: HTMLAnchorElement) => a.href);
    await this.act(() => this.page.goto(this.addressOnAnotherSite()));
    await this.page.evaluate((to) => {
      const link = document.createElement("a");
      link.href = to;
      link.textContent = "Sign out";
      document.body.replaceChildren(link);
    }, href);
    await this.act(() => this.page.getByRole("link", { name: "Sign out", exact: true }).click());
  }
  async anotherSiteLeavesDestinationCookie(destination: string) {
    await this.act(() => this.page.goto(this.addressOnAnotherSite()));
    await this.page.evaluate((d) => { document.cookie = `next=${encodeURIComponent(d)}; path=/`; }, destination);
  }

  // --- Forms sent from another site ----------------------------------------------------------------------------------
  async sendFormFromAnotherSite(texts: Record<string, string> = {}) {
    for (const [label, text] of Object.entries(texts)) await this.main.getByLabel(label).fill(text);
    // The form as the browser would send it: its absolute address, its method and its fields with their values.
    const form = await this.main.locator("form").first().evaluate((f: HTMLFormElement) => ({
      action: f.action,
      method: f.method,
      fields: Array.from(new FormData(f).entries()).map(([name, value]) => [name, String(value)] as [string, string]),
    }));
    // A page of another site (a plain answer of the mail catcher) is given a copy of the form and a button.
    await this.act(() => this.page.goto(this.addressOnAnotherSite()));
    await this.page.evaluate((copy) => {
      const f = document.createElement("form");
      f.method = copy.method;
      f.action = copy.action;
      for (const [name, value] of copy.fields) {
        const input = document.createElement("input");
        input.type = "hidden";
        input.name = name;
        input.value = value;
        f.appendChild(input);
      }
      const button = document.createElement("button");
      button.type = "submit";
      button.textContent = "Send";
      f.appendChild(button);
      document.body.replaceChildren(f);
    }, form);
    await this.act(() => this.page.getByRole("button", { name: "Send", exact: true }).click());
  }

  // --- Stylesheets and images ----------------------------------------------------------------------------------------
  async readBrokenStylesheetsAndImages() {
    return (await Promise.all(this.broken)).filter((url): url is string => url !== null);
  }

  async readPageProblems() { return [...this.problems]; }
  async readPageSecurityHeaders(): Promise<PageSecurityHeaders> {
    const shown = this.shown.get(this.page);
    const h = shown ? await shown.allHeaders() : {};
    return {
      contentSecurityPolicy: h["content-security-policy"] ?? null,
      frameOptions: h["x-frame-options"] ?? null,
      contentTypeOptions: h["x-content-type-options"] ?? null,
    };
  }
}

/** Requests a page's script makes, as Playwright names their kinds; the browser's own loads have other kinds. */
const SCRIPT_REQUESTS = new Set(["fetch", "xhr", "eventsource", "websocket"]);
