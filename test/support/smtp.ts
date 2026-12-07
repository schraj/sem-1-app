// A mail relay for tests (smtp-server): records each message as received, with its envelope and how the connection
// was made. Without `tls` it offers neither STARTTLS nor authentication, like the local mail catcher.
import type { AddressInfo } from "node:net";
import { SMTPServer, type SMTPServerOptions } from "smtp-server";
import { generate } from "selfsigned";

export interface Received {
  raw: string;
  from: string;
  to: string[];
  /** Whether the message travelled over TLS. */
  secure: boolean;
  /** The user the relay authenticated, if any. */
  user: string | undefined;
}

export interface TestRelay {
  port: number;
  received: Received[];
  /** Connections made to the relay. */
  connections: number;
  /** AUTH attempts the relay saw. */
  authAttempts: number;
  /** Refuse every recipient from now on (a relay that does not take the mail). */
  refuseRecipients(refuse: boolean): void;
  close(): Promise<void>;
}

/** A certificate for localhost, and the authority a test passes to the transport to trust it. */
export async function testCertificate(): Promise<{ key: string; cert: string }> {
  const pems = await generate([{ name: "commonName", value: "localhost" }], {
    keyType: "ec",
    extensions: [{ name: "subjectAltName", altNames: [{ type: 2, value: "localhost" }, { type: 7, ip: "127.0.0.1" }] }],
  });
  return { key: pems.private, cert: pems.cert };
}

export async function startRelay(opts: { tls?: { key: string; cert: string }; users?: Record<string, string>; offerAuth?: boolean; port?: number } = {}): Promise<TestRelay> {
  const received: Received[] = [];
  let refuse = false;
  let connections = 0;
  let authAttempts = 0;
  const offerAuth = opts.offerAuth ?? opts.users !== undefined;
  const disabled = [...(opts.tls ? [] : ["STARTTLS"]), ...(offerAuth ? [] : ["AUTH"])];
  const options: SMTPServerOptions = {
    logger: false,
    authOptional: !offerAuth,
    disabledCommands: disabled,
    ...(opts.tls ? { key: opts.tls.key, cert: opts.tls.cert } : { hideSTARTTLS: true }),
    onConnect(_session, cb) {
      connections++;
      cb();
    },
    onAuth(auth, _session, cb) {
      authAttempts++;
      if (opts.users && opts.users[auth.username ?? ""] === auth.password) return cb(null, { user: auth.username });
      return cb(new Error("Invalid username or password"));
    },
    onRcptTo(_address, _session, cb) {
      cb(refuse ? Object.assign(new Error("Recipient refused"), { responseCode: 550 }) : null);
    },
    onData(stream, session, cb) {
      const chunks: Buffer[] = [];
      stream.on("data", (c: Buffer) => chunks.push(c));
      stream.on("end", () => {
        received.push({
          raw: Buffer.concat(chunks).toString("utf8"),
          from: session.envelope.mailFrom ? session.envelope.mailFrom.address : "",
          to: session.envelope.rcptTo.map((r) => r.address),
          secure: session.secure,
          user: typeof session.user === "string" ? session.user : undefined,
        });
        cb();
      });
    },
  };
  const server = new SMTPServer(options);
  await new Promise<void>((resolve) => server.listen(opts.port ?? 0, "127.0.0.1", resolve));
  return {
    port: (server.server.address() as AddressInfo).port,
    received,
    get connections() {
      return connections;
    },
    get authAttempts() {
      return authAttempts;
    },
    refuseRecipients: (r) => void (refuse = r),
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}
