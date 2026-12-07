import type { APIRequestContext, Page } from "@playwright/test";
import type { Mail, MailMark, PageView, SeminarList } from "./driver";

/** Where each part of a page is, on one application. */
export type Regions = { header: string; userBox: string; siteName: string; main: string; footer: string };

/** Reads a whole page in one call. */
export async function readPage(page: Page, regions: Regions): Promise<PageView> {
  return page.evaluate((r) => {
    const clean = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();
    const main = document.querySelector(r.main);
    const site = document.querySelector(r.siteName);
    const siteHref = site?.getAttribute("href") ?? null;
    // A block is a paragraph-like element that holds no other block; the heading, the table and form fields are not.
    const blocks = main
      ? Array.from(main.querySelectorAll("p, li, div, section, article"))
          .filter((el) => !el.querySelector("p, li, div, section, article, table, label, input, textarea, button"))
          .filter((el) => !el.closest("table"))
          .map((el) => clean(el.textContent))
          .filter(Boolean)
      : [];
    const fields = main
      ? Array.from(main.querySelectorAll("label")).map((label) => {
          const input = (label.querySelector("input, textarea, select") ??
            (label.htmlFor ? document.getElementById(label.htmlFor) : null)) as HTMLInputElement | null;
          const kind = input ? (input.tagName === "INPUT" ? (input.getAttribute("type") ?? "text") : input.tagName.toLowerCase()) : "";
          return { label: clean(label.textContent), kind, value: input?.value ?? "" };
        })
      : [];
    const buttons = main
      ? Array.from(main.querySelectorAll("input[type=submit], button")).map((b) =>
          clean(b instanceof HTMLInputElement ? b.value : b.textContent),
        )
      : [];
    return {
      title: clean(document.title),
      siteName: clean(site?.textContent),
      // The list is the site's home: legacy links it as index.php, the new application as /. Repeated slashes (legacy's
      // pages opened from the mailed //cancel.php link) are one slash on both servers.
      siteNameLinksToList:
        siteHref !== null && new URL(siteHref, location.href).pathname.replace(/\/{2,}/g, "/").replace(/index\.php$/, "") === "/",
      userBox: clean(document.querySelector(r.userBox)?.textContent),
      heading: clean(main?.querySelector("h1")?.textContent),
      blocks,
      links: main ? Array.from(main.querySelectorAll("a")).filter((a) => !a.closest("table")).map((a) => clean(a.textContent)) : [],
      buttons,
      fields,
      footer: clean(document.querySelector(r.footer)?.textContent),
    };
  }, regions);
}

/** Reads the seminar list in one call. */
export async function readSeminarList(page: Page, regions: Regions): Promise<SeminarList> {
  const view = await readPage(page, regions);
  const table = await page.evaluate((mainSel) => {
    const clean = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();
    const t = document.querySelector(`${mainSel} table`);
    if (!t) return { columns: [] as string[], rows: [] as string[][] };
    const rows = Array.from(t.querySelectorAll("tr"));
    const head = rows.find((tr) => tr.querySelector("th"));
    return {
      columns: head ? Array.from(head.querySelectorAll("th")).map((c) => clean(c.textContent)) : [],
      rows: rows.filter((tr) => tr !== head).map((tr) => Array.from(tr.querySelectorAll("td")).map((c) => clean(c.textContent))),
    };
  }, regions.main);
  return {
    heading: view.heading,
    columns: table.columns,
    rows: table.rows.map(([date = "", time = "", title = "", room = "", places = "", link = ""]) => ({ date, time, title, room, places, link })),
    blocks: view.blocks,
  };
}

/** As many mails as one listing asks for: more than a test mail catcher keeps. */
const LISTING_LIMIT = 10000;

type Listed = { ID: string; Created: string };

/** Asks the Mailpit mail catcher (both applications' test environments use one) for a listing, through its API. */
async function list(api: APIRequestContext, mailURL: string, path: string, params: Record<string, string>): Promise<Listed[]> {
  const answer = await api.get(`${mailURL}/api/v1/${path}`, { params: { ...params, limit: String(LISTING_LIMIT) } });
  if (!answer.ok()) throw new Error(`setup: the mail catcher at ${mailURL} answered ${answer.status()}`);
  const { messages, messages_count, total } = (await answer.json()) as { messages: Listed[]; messages_count?: number; total: number };
  const count = messages_count ?? total;
  if (messages.length < count) throw new Error(`setup: the mail catcher listed ${messages.length} of ${count} mails`);
  return messages;
}

/** Notes the mails the mail catcher holds now, in one listing. */
export async function markMailbox(api: APIRequestContext, mailURL: string): Promise<MailMark> {
  return { ids: new Set((await list(api, mailURL, "messages", {})).map((m) => m.ID)) };
}

/** Reads the mails to this address that are not in the mark, oldest first. */
export async function readMailsTo(api: APIRequestContext, mailURL: string, email: string, after: MailMark): Promise<Mail[]> {
  // The listing is newest first; reversed, and then put in order of receipt, mails received in the same instant stay
  // in the order the mail catcher took them.
  const found = (await list(api, mailURL, "search", { query: `to:"${email}"` }))
    .filter((m) => !after.ids.has(m.ID))
    .reverse()
    .sort((a, b) => a.Created.localeCompare(b.Created));
  const mails: Mail[] = [];
  for (const m of found) {
    const raw = await (await api.get(`${mailURL}/api/v1/message/${m.ID}/raw`)).text();
    const split = raw.search(/\r?\n\r?\n/);
    const head = raw.slice(0, split).replace(/\r?\n[ \t]+/g, " ");
    const body = raw.slice(split).replace(/^\r?\n\r?\n/, "");
    const headers = head.split(/\r?\n/).map((l) => [l.slice(0, l.indexOf(":")).trim().toLowerCase(), l.slice(l.indexOf(":") + 1).trim()] as const);
    const value = (name: string) => headers.find(([n]) => n === name)?.[1] ?? "";
    mails.push({
      to: value("to"),
      from: value("from"),
      subject: value("subject"),
      body,
      headerNames: headers.map(([n]) => n),
      raw,
      received: m.Created,
    });
  }
  return mails;
}
