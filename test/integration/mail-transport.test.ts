// The SMTP transport (A24, QR-15, DR-07) against test relays: TLS required by default, STARTTLS whenever offered,
// credentials only over TLS and only when the relay accepts them, the certificate always verified. The test's own
// certificate authority is passed to the transport here only.
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { createMailTransport, sendRawMail } from "../../server/mail/transport.server";
import type { Config } from "../../server/config/config.server";
import { startRelay, testCertificate, type TestRelay } from "../support/smtp";

const MAIL = {
  raw: "To: sem-1-w5@example.org\r\nSubject: sem-1-w5\r\nFrom: sem-1-w5 <sender@example.org>\r\nContent-Type: text/plain; charset=utf-8\r\n\r\nsem-1-w5\r\n\r\n",
  envelope: { from: "sender@example.org", to: ["sem-1-w5@example.org"] },
};

let cert: { key: string; cert: string };
let relay: TestRelay | undefined;
beforeAll(async () => { cert = await testCertificate(); });
afterEach(async () => { await relay?.close(); relay = undefined; });

const smtp = (port: number, over: Partial<Config["smtp"]> = {}): Config["smtp"] =>
  ({ host: "localhost", port, secure: false, requireTls: true, user: undefined, password: undefined, ...over });
const send = (s: Config["smtp"], trust = true) => sendRawMail(MAIL, createMailTransport(s, trust ? { ca: cert.cert } : undefined));

describe("[A24] [QR-15] mail travels encrypted and authenticated where possible", () => {
  it("[A24] [QR-15] by default TLS is required: a relay that offers no STARTTLS receives nothing", async () => {
    relay = await startRelay();
    await expect(send(smtp(relay.port))).rejects.toMatchObject({ code: "ETLS" });
    expect(relay.received).toEqual([]);
  });

  it("[A24] [QR-15] with TLS required, the connection is upgraded with STARTTLS and the message arrives unchanged", async () => {
    relay = await startRelay({ tls: cert });
    await send(smtp(relay.port));
    expect(relay.received).toEqual([{ raw: MAIL.raw, from: "sender@example.org", to: ["sem-1-w5@example.org"], secure: true, user: undefined }]);
  });

  it("[A24] [QR-15] with SMTP_REQUIRE_TLS=false STARTTLS is still used whenever the relay offers it", async () => {
    relay = await startRelay({ tls: cert });
    await send(smtp(relay.port, { requireTls: false }));
    expect(relay.received.map((r) => r.secure)).toEqual([true]);
  });

  it("[A24] with SMTP_REQUIRE_TLS=false and a relay without TLS (the local mail catcher), the message is sent", async () => {
    relay = await startRelay();
    await send(smtp(relay.port, { requireTls: false }));
    expect(relay.received.map((r) => r.secure)).toEqual([false]);
  });

  it("[A24] [QR-15] configured credentials are sent over TLS and the relay authenticates them", async () => {
    relay = await startRelay({ tls: cert, users: { "sem-1-w5": "sem-1-w5-secret" } });
    await send(smtp(relay.port, { user: "sem-1-w5", password: "sem-1-w5-secret" }));
    expect(relay.received.map((r) => [r.secure, r.user])).toEqual([[true, "sem-1-w5"]]);
  });

  it("[A24] [QR-15] with credentials, TLS is required even when SMTP_REQUIRE_TLS=false: a relay without TLS gets neither the credentials nor the mail", async () => {
    relay = await startRelay({ offerAuth: true, users: { "sem-1-w5": "sem-1-w5-secret" } });
    await expect(send(smtp(relay.port, { requireTls: false, user: "sem-1-w5", password: "sem-1-w5-secret" }))).rejects.toMatchObject({ code: "ETLS" });
    expect(relay.authAttempts).toBe(0);
    expect(relay.received).toEqual([]);
  });

  it("[A24] [QR-15] credentials the relay refuses stop the mail", async () => {
    relay = await startRelay({ tls: cert, users: { "sem-1-w5": "sem-1-w5-secret" } });
    await expect(send(smtp(relay.port, { user: "sem-1-w5", password: "wrong" }))).rejects.toMatchObject({ code: "EAUTH" });
    expect(relay.received).toEqual([]);
  });

  it("[A24] [QR-15] with credentials configured, a relay that offers no authentication receives nothing", async () => {
    relay = await startRelay({ tls: cert, offerAuth: false });
    await expect(send(smtp(relay.port, { user: "sem-1-w5", password: "sem-1-w5-secret" }))).rejects.toThrow();
    expect(relay.received).toEqual([]);
  });

  it("[A24] [QR-15] the relay's certificate is verified: one no trusted authority signed receives nothing", async () => {
    relay = await startRelay({ tls: cert });
    await expect(send(smtp(relay.port), false)).rejects.toThrow(/certificate/);
    expect(relay.received).toEqual([]);
  });
});
