// The confirmation mail as composed (A29, DR-07): legacy's four headers, legacy's body, CR LF, the cancel link from the
// configured site address (A17), control characters made spaces, the envelope sender from the sender setting.
import { describe, expect, it } from "vitest";
import { composeConfirmation, envelopeSender, type Confirmation } from "../../server/mail/confirmation.server";

const base: Confirmation = {
  to: "sem-1-w5-fiona@example.org",
  name: "Fiona Grant",
  seminar: { title: "Copyright for Teaching", date: "2026-12-14", time: "15:00", room: "Library Seminar Room" },
  siteUrl: "http://localhost:8480/",
  token: "T0k3n_-abcdefghijklmnopqrstuvwxyz0123456789",
  mailFrom: "Staff Development <staffdev@example.org>",
};

describe("[A29] [S-03.02.02] [S-03.02.05] the confirmation mail as composed", () => {
  it("[A29] [A17] [QR-13] is legacy's message byte for byte: To, Subject, From, Content-Type, the body line by line, CR LF, an empty line after the sign-off", () => {
    const { raw, envelope } = composeConfirmation(base);
    expect(raw).toBe(
      "To: sem-1-w5-fiona@example.org\r\n" +
        "Subject: Your place at: Copyright for Teaching\r\n" +
        "From: Staff Development <staffdev@example.org>\r\n" +
        "Content-Type: text/plain; charset=utf-8\r\n" +
        "\r\n" +
        "Dear Fiona Grant,\r\n" +
        "\r\n" +
        "Thank you for signing up. Your place is booked:\r\n" +
        "\r\n" +
        "  Copyright for Teaching\r\n" +
        "  Monday 14 December 2026 at 15:00\r\n" +
        "  Library Seminar Room\r\n" +
        "\r\n" +
        "If you can no longer come, please cancel so that someone else can have the place:\r\n" +
        "http://localhost:8480//cancel?token=T0k3n_-abcdefghijklmnopqrstuvwxyz0123456789\r\n" +
        "\r\n" +
        "Staff Development\r\n" +
        "\r\n",
    );
    expect(envelope).toEqual({ from: "staffdev@example.org", to: ["sem-1-w5-fiona@example.org"] });
  });

  it("[A17] builds the link from the site address as configured, with no slash added or removed", () => {
    expect(composeConfirmation({ ...base, siteUrl: "https://seminars.example.org" }).raw).toContain("\r\nhttps://seminars.example.org/cancel?token=T0k3n_");
  });

  it("[A29] [QR-13] keeps a non-ASCII title as UTF-8 text in the subject and the body, unencoded", () => {
    const { raw } = composeConfirmation({ ...base, seminar: { ...base.seminar, title: "Café ünïcode – Ethik" } });
    expect(raw).toContain("\r\nSubject: Your place at: Café ünïcode – Ethik\r\n");
    expect(raw).toContain("\r\n  Café ünïcode – Ethik\r\n");
  });

  it("[A29] makes a control character in the recipient or the subject a space and drops trailing white space, as PHP's mail() does", () => {
    const { raw, envelope } = composeConfirmation({ ...base, to: "a@b.c\r\nBcc: x@y.z \n", seminar: { ...base.seminar, title: "T\r\nBcc: x@y.z\t" } });
    const head = raw.slice(0, raw.indexOf("\r\n\r\n")).split("\r\n");
    expect(head).toEqual(["To: a@b.c  Bcc: x@y.z", "Subject: Your place at: T  Bcc: x@y.z", "From: Staff Development <staffdev@example.org>", "Content-Type: text/plain; charset=utf-8"]);
    expect(envelope.to).toEqual(["a@b.c  Bcc: x@y.z"]);
  });

  it("[A29] makes a control character in the sender setting a space, so the setting cannot add a header (unobservable-fix)", () => {
    const { raw } = composeConfirmation({ ...base, mailFrom: "x@y.z\r\nBcc: spy@example.org" });
    const head = raw.slice(0, raw.indexOf("\r\n\r\n")).split("\r\n");
    expect(head).toEqual(["To: sem-1-w5-fiona@example.org", "Subject: Your place at: Copyright for Teaching", "From: x@y.z  Bcc: spy@example.org", "Content-Type: text/plain; charset=utf-8"]);
  });

  it("[A29] [S-03.02.02] keeps line breaks inside a name or room in the body, as CR LF", () => {
    expect(composeConfirmation({ ...base, seminar: { ...base.seminar, room: "Room 1\nFloor 2" } }).raw).toContain("\r\n  Room 1\r\nFloor 2\r\n");
  });

  it("[A29] the envelope sender is the address inside the sender setting, or none when it has no address", () => {
    expect(envelopeSender("Staff Development <staffdev@example.org>")).toBe("staffdev@example.org");
    expect(envelopeSender(" staffdev@example.org ")).toBe("staffdev@example.org");
    expect(envelopeSender("")).toBe("");
    expect(envelopeSender("Staff Development")).toBe("");
    expect(envelopeSender("<>")).toBe("");
  });
});
