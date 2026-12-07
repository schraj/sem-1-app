// The one SMTP transport (DR-07). TLS is required by default and whenever credentials are configured; STARTTLS is
// used whenever the relay offers it; credentials are sent only over TLS, and sending fails unless the relay accepts
// them; the relay's certificate is always verified (A24, QR-15).
import nodemailer, { type Transporter } from "nodemailer";
import { config, type Config } from "../config/config.server";

/** DR-07: the longest waits for the relay, in milliseconds. */
export const MAIL_TIMEOUTS = { connectionTimeout: 5_000, greetingTimeout: 5_000, socketTimeout: 10_000 } as const;

/**
 * A transport for these SMTP settings. `trust` adds certificate authorities to the ones the system trusts (a test's
 * own authority); nothing turns certificate verification off.
 */
export function createMailTransport(smtp: Config["smtp"], trust?: { ca: string }): Transporter {
  const credentials = smtp.user !== undefined && smtp.password !== undefined;
  return nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.secure,
    requireTLS: smtp.requireTls || credentials,
    ...(credentials ? { auth: { user: smtp.user, pass: smtp.password }, forceAuth: true } : {}),
    tls: { rejectUnauthorized: true, ...(trust ? { ca: trust.ca } : {}) },
    ...MAIL_TIMEOUTS,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
}

export interface RawMail {
  /** The whole message, headers and body, sent as it is. */
  raw: string;
  envelope: { from: string; to: string[] };
}

let transport: Transporter | undefined;

/** Hands a composed message to the relay once; rejects when the relay does not take it. Nothing is retried. */
export async function sendRawMail(mail: RawMail, via: Transporter = (transport ??= createMailTransport(config().smtp))): Promise<void> {
  await via.sendMail({ raw: mail.raw, envelope: mail.envelope });
}
