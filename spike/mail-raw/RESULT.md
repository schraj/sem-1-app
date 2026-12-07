# Spike: does nodemailer `raw` + `envelope` reproduce legacy's header set?

Throwaway prototype on branch `spike/mail-raw`. Not to be merged. Run date 2026-12-06.

## Versions

| Component | Version |
|---|---|
| Node.js | v26.13.0 |
| nodemailer | 10.6.4 (latest on npm at run time) |
| smtp-server | 3.21.9 |
| selfsigned (test cert only) | 5.5.0 |
| Mailpit (`axllent/mailpit:latest`) | v1.34.1 |

Scripts: `mailpit.mjs` (points 1-6), `extra.mjs` (trailing line, LF input, dot line, server without 8BITMIME/SMTPUTF8), `tls.mjs` (point 7).
Their full output is in `out-mailpit.txt`, `out-extra.txt`, `out-tls.txt`. Re-run with `npm install` then `node <script>` (Mailpit on SMTP 39225 / HTTP 39281).

## Raw message sent (`\r\n` shown explicitly, token shortened)

```
To: sem-1-spike@example.org\r\n
Subject: Booking confirmed: Café culture – ünïcode\r\n
From: seminars@example.org\r\n
Content-Type: text/plain; charset=utf-8\r\n
\r\n
Hello Spike Person,\r\n
\r\n
your place on "Café culture – ünïcode" is booked.\r\n
\r\n
To cancel, open http://localhost:8080/cancel?token=abcd…\r\n
\r\n
Staff Development\r\n
```

Sent as `transporter.sendMail({ envelope: { from: 'seminars@example.org', to: 'sem-1-spike@example.org' }, raw })`.

## Raw message as received (Mailpit `GET /api/v1/message/<ID>/raw`)

```
Message-ID: <4XdAxodYVMNNI7X61adnev@mailpit>\r\n                         <- added by Mailpit
Return-Path: <seminars@example.org>\r\n                                   <- added by Mailpit
Received: from <client-host> (unknown [172.17.0.1])\r\n              <- added by Mailpit
        by fc7fe7fbbe28 (Mailpit) with SMTP\r\n
        for <sem-1-spike@example.org>; Mon, 7 Dec 2026 04:43:44 +0000 (UTC)\r\n
To: sem-1-spike@example.org\r\n
Subject: Booking confirmed: Café culture – ünïcode\r\n
From: seminars@example.org\r\n
Content-Type: text/plain; charset=utf-8\r\n
\r\n
Hello Spike Person,\r\n
\r\n
your place on "Café culture – ünïcode" is booked.\r\n
\r\n
To cancel, open http://localhost:8080/cancel?token=abcd…\r\n
\r\n
Staff Development\r\n
```

The bytes sent occur verbatim in what was received (`received.indexOf(sent) >= 0`, nothing after them). Everything before them is Mailpit's own prefix. Same result with `raw` as a string and as a `Buffer`.

## Answers

**1. Is `raw` sent unchanged? Who adds which header?**
Yes. nodemailer adds **no header at all** in raw mode: the sent bytes appear byte-for-byte in the received message.
Mailpit prepends three headers: `Received:` (always), `Return-Path:` (only when the envelope sender is not empty), and `Message-ID: <…@mailpit>` (only when the message has none; in the normal-API case, which carries its own Message-ID, Mailpit adds none).
No `Date`, `MIME-Version` or `Content-Transfer-Encoding` appear, which matches what the brief says legacy's mail looks like in Mailpit. (Whether legacy's mail also shows Mailpit's `Message-ID`/`Return-Path`/`Received` was not checked here; the spike did not touch legacy. By Mailpit's behaviour shown above it should, for the same reasons.)

**2. Raw UTF-8 subject.**
Arrives intact as raw 8-bit bytes; Mailpit's API `Subject` decodes to `"Booking confirmed: Café culture – ünïcode"`.
nodemailer does **not** require or request SMTPUTF8 or 8BITMIME: Mailpit advertises both (`250-8BITMIME`, `250 SMTPUTF8`), but nodemailer's `MAIL FROM:<seminars@example.org>` carried no `BODY=8BITMIME` or `SMTPUTF8` parameter. Against an `smtp-server` with `hide8BITMIME` and `hideSMTPUTF8` (neither extension offered), the same raw message was still accepted and the server received identical bytes (`extra.mjs`, case D). So nodemailer passes 8-bit raw content through without negotiation; acceptance depends only on the relay being lenient, as PHP `mail()`/sendmail also is.

**3. Trailing empty line and CR LF.**
Both survive. A body ending `Staff Development\r\n\r\n` arrived ending `Staff Development\r\n\r\n`, and Mailpit's `Text` field ends the same way (`extra.mjs`, case A). Extra findings: raw input with bare LF is normalised to CR LF by nodemailer on the wire (received bytes equal the CR LF version; case B and `tls.mjs` 7e); a body line starting with `.` is dot-stuffed and arrives intact (case C).

**4. Empty `From:` and empty envelope sender.**
With `From: ` (no value) in the raw message and `envelope.from` set to `''`, to `null`, or omitted, nodemailer sends `MAIL FROM:<>` in all three cases (`info.envelope.from === ''`). Mailpit accepts it (`250 2.0.0 Ok: queued`), stores the header as `From: \r\n` unchanged, adds no `Return-Path`, and its API shows `From: {"Name":"","Address":""}`, `ReturnPath: ""`. A real relay may reject a null sender or an empty From; untested here.

**5. Normal (non-raw) API headers.**
`sendMail({ from, to, subject, text })` produced, in this order: `From`, `To`, `Subject`, `Message-ID: <uuid@example.org>`, `Content-Transfer-Encoding`, `Date`, `MIME-Version: 1.0`, `Content-Type: text/plain; charset=utf-8`. So it adds **Message-ID, Content-Transfer-Encoding, Date, MIME-Version** beyond legacy's four. Additionally, with non-ASCII content:
- the subject is RFC 2047 encoded and folded: `=?UTF-8?Q?Booking_confirmed=3A_Caf=C3=A9_culture_?=` / ` =?UTF-8?Q?=E2=80=93_=C3=BCn=C3=AFcode?=` (Mailpit decodes it to the same text);
- the body becomes `quoted-printable`, including a soft line break inside the long cancel URL (`…token=3Dabcdef…=\r\n0123456789`). A spec reading the raw source would break on this; one reading Mailpit's decoded `Text` would not.
With ASCII-only content, CTE is `7bit` and the subject is not encoded. On a server without 8BITMIME the normal API also used quoted-printable.

**6. `transporter.verify()`.**
Works against Mailpit: returns `true` in 18.4 ms on a cold first call, 1.8 ms on the second (local Docker). Against the STARTTLS+AUTH `smtp-server` it returned `true` in 111.2 ms, and the server saw a full STARTTLS upgrade and AUTH, so `verify()` tests TLS and credentials too, not only the TCP connection. Against Mailpit with `requireTLS: true` it rejects with `ETLS` (see 7). Suitable for a health check (with a timeout set: `connectionTimeout`/`greetingTimeout`).

**7. STARTTLS + AUTH (`smtp-server`, self-signed cert).**
| Case | Result |
|---|---|
| 7a `secure:false`, `auth`, `tls:{ ca: testCert }` | OK. Server saw: connect (plain) -> STARTTLS upgraded -> `AUTH PLAIN` on secure channel -> MAIL FROM as authenticated user; body identical. nodemailer upgrades opportunistically without being told to. |
| 7a2 same + `requireTLS:true` | OK, same sequence. |
| 7b no `ca` | FAIL `ESOCKET self-signed certificate` (certificate verification on by default; no send). |
| 7c wrong password | FAIL `EAUTH 535 Invalid username or password` (after TLS upgrade). |
| 7d `ignoreTLS:true` + auth | FAIL `EAUTH 538 Must issue a STARTTLS command first` (server refuses plain-text auth). |
| 7g `requireTLS:true` vs Mailpit (no STARTTLS) | FAIL `ETLS Error upgrading connection with STARTTLS: 502 5.5.1 Command not implemented`. Nothing sent. `verify()` fails the same way (7h). |
| 7i `auth` set, no `requireTLS`, vs Mailpit (no STARTTLS, no AUTH advertised) | **OK, sent in plain text and unauthenticated**, no error or warning. |

(In the 7f line of `out-tls.txt` the "server saw" list also contains the 7e events because the event log was not cleared between them; the second connect/STARTTLS/AUTH is `verify()`'s.)

Consequence for the floor item "encrypted, authenticated connection where the relay offers one": nodemailer's default (`secure:false`, no `requireTLS`) does exactly that — it uses STARTTLS and AUTH when offered and silently falls back to plain, unauthenticated delivery when not (7i). If the design wants "where the relay offers one" to mean a downgrade cannot go unnoticed, it needs `requireTLS: true` per environment (with Mailpit in dev/CI configured without it, or Mailpit started with its own STARTTLS cert), since 7g shows `requireTLS` cannot be used against plain Mailpit.

## Recommendation

**Yes: `sendMail({ envelope: { from, to }, raw })` reproduces legacy's header set exactly** — nodemailer adds nothing, the raw UTF-8 subject, CR LF endings and the trailing empty line arrive byte-for-byte, and the only extra headers (`Received`, `Return-Path`, `Message-ID`) are Mailpit's, which it would add to legacy's `mail()` output for the same reasons. The normal API does not: it adds `Message-ID`, `Date`, `MIME-Version` and `Content-Transfer-Encoding`, RFC 2047 encodes the subject and quoted-printable encodes the body.

Costs of the raw route to weigh in the decision record: the application must build the message itself (header injection must be prevented by rejecting CR/LF in the title and addresses, since nodemailer does no escaping in raw mode); the 8-bit subject is not standards-conformant without SMTPUTF8 and is accepted only by lenient relays (a strict relay could reject it, as it could legacy's); and the missing `Date`/`Message-ID` may lower deliverability on real relays. If parity is judged on Mailpit's decoded `Subject`/`Text` fields rather than raw bytes, the normal API is indistinguishable there (decoded subject and text were equal) and only the raw header list differs.
