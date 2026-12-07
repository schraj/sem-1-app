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
  return nodemailer.createTransport(transportOptions(smtp, trust));
}

function transportOptions(smtp: Config["smtp"], trust?: { ca: string }) {
  const credentials = smtp.user !== undefined && smtp.password !== undefined;
  return {
    host: smtp.host,
    port: smtp.port,
    secure: smtp.secure,
    requireTLS: smtp.requireTls || credentials,
    ...(credentials ? { auth: { user: smtp.user!, pass: smtp.password! }, forceAuth: true } : {}),
    tls: { rejectUnauthorized: true, ...(trust ? { ca: trust.ca } : {}) },
    ...MAIL_TIMEOUTS,
    disableFileAccess: true,
    disableUrlAccess: true,
  };
}

/**
 * Checks the relay as sending would reach it (A20, A24): connects with the same settings and timeouts, and logs in
 * when credentials are configured. It rejects when the relay cannot be reached, refuses the credentials, or offers
 * authentication while none is configured (nodemailer's `forceAuth` makes that last case an error, code ENOAUTH).
 */
export async function verifyRelay(smtp: Config["smtp"], trust?: { ca: string }): Promise<void> {
  const check = nodemailer.createTransport({ ...transportOptions(smtp, trust), forceAuth: true });
  try {
    await check.verify();
  } finally {
    check.close();
  }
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
