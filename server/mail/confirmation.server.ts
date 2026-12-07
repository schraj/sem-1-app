// The confirmation mail of a booking (F-03.02, A29, DR-07): legacy's message exactly (signup.php:50-61 at cd6344d),
// composed here as raw text and handed to the transport unchanged.
import { longDate } from "../time/time.server";
import { sendRawMail, type RawMail } from "./transport.server";

export interface Confirmation {
  /** The account's email address as recorded. */
  to: string;
  /** The account's name at the moment of booking. */
  name: string;
  seminar: { title: string; date: string; time: string; room: string };
  /** The configured site address, as configured (legacy's shipped value ends in "/", giving a double slash, B-15). */
  siteUrl: string;
  token: string;
  /** The mail_from setting as read on this request. */
  mailFrom: string;
}

// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f]/g;
// eslint-disable-next-line no-control-regex
const TRAILING_SPACE = /[ \t\n\u000b\f\r]+$/;

/**
 * A header value as PHP's mail() writes To and Subject: trailing white space removed and every other control character
 * made a space, so a value can never start a new header line.
 */
function headerValue(value: string): string {
  return value.replace(TRAILING_SPACE, "").replace(CONTROL, " ");
}

/** The address the relay is told the mail is from: the one inside the sender setting, or none (`<>`). */
export function envelopeSender(mailFrom: string): string {
  const bracketed = /<([^<>\s]+@[^<>\s]+)>/.exec(mailFrom);
  if (bracketed) return bracketed[1]!;
  const bare = mailFrom.trim();
  return /^[^\s<>@]+@[^\s<>@]+$/.test(bare) ? bare : "";
}

/** The cancel link of a booking: the configured site address, then the cancel page with the token (A11, A17). */
export function cancelLink(siteUrl: string, token: string): string {
  return `${siteUrl}/cancel?token=${token}`;
}

/** The message as legacy's mail() hands it to the relay: four headers, the body, CR LF line endings. */
export function composeConfirmation(c: Confirmation): RawMail {
  const to = headerValue(c.to);
  const body =
    `Dear ${c.name},\n\n` +
    "Thank you for signing up. Your place is booked:\n\n" +
    `  ${c.seminar.title}\n` +
    `  ${longDate(c.seminar.date)} at ${c.seminar.time}\n` +
    `  ${c.seminar.room}\n\n` +
    "If you can no longer come, please cancel so that someone else can have the place:\n" +
    `${cancelLink(c.siteUrl, c.token)}\n\n` +
    "Staff Development\n";
  // The sender setting's control characters become spaces too, so the setting cannot add a header (A29).
  const headers = [`To: ${to}`, `Subject: ${headerValue(`Your place at: ${c.seminar.title}`)}`, `From: ${c.mailFrom.replace(CONTROL, " ")}`, "Content-Type: text/plain; charset=utf-8"];
  // PHP's mail() ends the message with one more line break than the body has (S-03.02.05).
  const raw = `${headers.join("\n")}\n\n${body}\n`.replace(/\r?\n/g, "\r\n");
  return { raw, envelope: { from: envelopeSender(c.mailFrom), to: [to] } };
}

/**
 * Sends the confirmation once (A23) and tells whether the relay took it. A failure, a refusal or a wait past DR-07's
 * time limits is logged on one line and does not undo the booking; nothing is retried. The line names neither the
 * token nor the note (A19).
 */
export async function sendConfirmation(c: Confirmation): Promise<boolean> {
  try {
    await sendRawMail(composeConfirmation(c));
    return true;
  } catch (err) {
    const e = err as { code?: unknown; message?: unknown };
    console.error(`confirmation mail not sent: ${String(e.code ?? "")} ${String(e.message ?? err)}`.replace(/\s+/g, " ").trim());
    return false;
  }
}
