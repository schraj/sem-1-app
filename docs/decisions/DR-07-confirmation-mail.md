# DR-07: How the confirmation mail is sent

Status: approved by the operator on PR #141 (review of 2026-12-07T06:44:03Z).

Chosen alternative: a.

## Decision

The confirmation mail is sent within the booking request, after the booking has been committed, through one SMTP transport (nodemailer). If sending fails, the failure is logged, the booking stands, and nothing is retried. The message carries exactly legacy's headers and body. Mail uses TLS whenever the relay offers it, and when credentials are configured it is sent only over TLS and only if the relay accepts them.

## Summary

- **Chosen:** a raw message with legacy's header set, handed to nodemailer with an explicit envelope, so nothing is added (S-03.02.05; B-22, B-17 kept; spike S3). Control characters in To and Subject become spaces, as legacy's mail function does.
- **Transport:** TLS required by default (only the local mail-catcher configurations turn it off); STARTTLS whenever offered. When credentials are configured, TLS is required and sending is refused unless the relay accepts them. Timeouts: 5 s connect, 5 s greeting, 10 s socket. Health reuses the relay check for 30 s and is unhealthy when the relay offers authentication but none is configured.
- **Costs:** a failed mail leaves the member without a cancel link, as in legacy (B-11, QR-06). The envelope sender becomes the configured sender (a regression with a recommendation, #139).
- **Rejected:** (b) an outbox with retries contradicts QR-06, keeps every cancel link and makes "no mail" specs timing-dependent; (c) an external mail API is never exercised by tests and cannot be set up in this run.
- **Revisit if** the owner wants lost confirmations retried or reported (B-11).

## Read first in the briefing

§2 Walkthrough A, the confirmation mail step; §1 "Things in the system" (confirmation mail).

## Appendix A: the alternatives

Each alternative was written by a separate subagent that saw none of the others. They are reproduced as written; where the record's decision differs from the alternative's text, the decision and Appendix C govern.

### DR-07 alternative a: As legacy, send in the request after the booking is stored (SMTP via nodemailer), log a failure, no retry

#### What it is
- The booking handler (Node server) stores the booking in PostgreSQL and **commits**; only then does it build the mail
  and send it, in the same HTTP request, with one `nodemailer` SMTP transport created once at start-up from settings
  (`SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE` for implicit TLS, `SMTP_REQUIRE_TLS`, optional `SMTP_USER`/`SMTP_PASSWORD`).
- The handler awaits `transporter.sendMail(...)` with short `connectionTimeout`/`greetingTimeout`/`socketTimeout`
  (a few seconds, figure set in this record), so a dead relay cannot hang the page. On any error it writes one log line
  (QR-08: no token, no note) and carries on; the response is the normal confirmation page. No queue, no outbox table,
  no retry, no second process.
- Mail is plain text, `text/plain; charset=utf-8`; From is the `mail_from` setting read at send time (S-04.01.03); To
  is the bare address (S-03.02.05); the cancel link is built from the configured site address (QR-17).
- Health (QR-21): the health route calls `transporter.verify()` (connect + EHLO, + AUTH when configured) with the same
  timeouts, beside a database `SELECT 1`.
- Locally and in CI the relay is the mail catcher (Mailpit) the parity suite already reads; no TLS there, so nodemailer
  sends in clear because none is offered (QR-15 allows this unless `SMTP_REQUIRE_TLS` is set).

#### How it meets the requirements
- **S-03.02.01, S-03.01.11**: one mail per accepted booking, sent after commit; refusals return before the send, so
  no mail. With QR-09's database rule (one active booking), a second concurrent submission fails before sending: one mail.
- **S-03.02.04 / QR-06**: kept exactly: booking stands, same confirmation text, no retry. Differs only by the log line
  QR-06/QR-08 already ask for (legacy logs nothing; this is an unobservable change to users).
- **B-11 kept** as legacy has it (the page claims a mail was sent). Strain: one could argue a member with no cancel link
  is "blocked from a task" (cancelling); this alternative treats it as kept and leaves it for the owner (owner-decisions).
- **QR-15**: nodemailer upgrades with STARTTLS whenever the server offers it (default `ignoreTLS: false`), refuses to
  continue in clear with `requireTLS: true`, authenticates when `auth` is set. Integration test against a test SMTP
  server (`smtp-server` package) offering STARTTLS with a self-signed certificate.
- **QR-21**: `verify()` gives a real reachability check of the relay.
- **QR-13 / S-03.02.05**: content type held. **Strain**: nodemailer always adds `Date`, `Message-ID`,
  `MIME-Version`, `Content-Transfer-Encoding`, and encodes a non-ASCII subject (RFC 2047). That incidentally fixes
  B-22 and B-17, but makes the headers differ from legacy: listed in `docs/differences.md`; parity specs compare
  To/From/Subject (decoded)/body, not the raw header set. Envelope sender becomes the From address, not `www-data@host`.
- **QR-17**: link from settings only; forged-Host test reads the mail in the catcher.

#### Costs
- Build: smallest possible: one mail module (~60 lines), one transport factory, one health check. One dependency
  (`nodemailer`, the conventional Node choice) plus `smtp-server` as a dev dependency for the QR-15 test.
- Run: nothing extra to operate: no worker, no queue table, no scheduler.
- Test / CI: E2E reads Mailpit as legacy specs do; QR-06 test points the transport at a closed port and asserts the
  booking row and the confirmation text; no extra CI job. Booking requests take the SMTP round trip (milliseconds
  against Mailpit), so no measurable CI time.
- Learn: a newcomer reads one function: store, commit, send, log. Same shape as legacy's `signup.php`.

#### Risks, and what shows each early
- **Slow or hung relay slows bookings** (the user waits up to the timeout). Shown by the QR-06 integration test
  timing with a blackholed port; a request-duration line in the log in use.
- **Silent lost mails in production** (B-11 kept): member has no cancel link and nobody knows except via the log.
  Shown by error lines in the log; owner decision on B-11 may later turn this into a retry or an on-page notice.
- **Mail sent but response lost / crash between commit and send**: booking without mail, same as legacy's failure
  mode; accepted under QR-06.
- **Header differences break a parity spec** that reads raw headers: shown on the first mail spec run on both sides.

#### Cost of reversing it later
Low. The send is one call behind one function (`sendConfirmation(booking)`). Moving to an outbox table plus a worker
with retries means: a migration for the outbox, writing the row inside the booking transaction instead of sending, a
worker process (or in-process poller), changes to health and to the QR-06 test, and a new difference if the
confirmation text changes. Pages, the mail content and the parity specs stay as they are.

### DR-07 alternative b: Transactional outbox with a background sender

#### What it is
- A table `mail_outbox` in the application's PostgreSQL database: id, booking id, recipient, rendered subject and
  body (text, UTF-8), `status` (`pending`, `sent`, `failed`), `attempts`, `next_attempt_at`, `last_error` (no body or
  token in the error), timestamps. The booking insert and the outbox insert happen in **one transaction**, so a booking
  never exists without its pending mail and a refused booking (duplicate, full, closed) leaves no mail (S-03.02.01).
- The message is rendered at booking time (cancel link from the configured site address, QR-17; dates in the
  configured time zone; the `mail_from` setting read at that moment, S-04.01.03), so the mail says what the booking was.
- A sender loop in the **same Node process** as the web server (no separate service): every few seconds it claims
  due rows with `SELECT … FOR UPDATE SKIP LOCKED`, sends each with **Nodemailer** over SMTP, and marks it `sent`, or
  increments `attempts` and sets `next_attempt_at` with back-off. A library job queue on PostgreSQL (**pg-boss**) can
  replace the hand-written loop; the conventional choice is pg-boss if the design names it, else the ~60-line loop.
- Nodemailer transport: `requireTLS` when configured as required, opportunistic STARTTLS otherwise, `auth` when
  credentials are set (QR-15). The same transport's `verify()` serves the health check (QR-21).
- The booking page answers immediately with legacy's text "A confirmation has been sent to <email>." (S-03.01.x);
  nothing about the mail's progress is shown.
- Tests: a setting `MAIL_SEND_INLINE` is **not** offered; instead integration tests call the sender's `drainOnce()`
  directly, and E2E specs poll the mail catcher until the message arrives (bounded wait), as they must for legacy's
  `sendmail`, which is also asynchronous.

#### How it meets the requirements
- **QR-06** (booking stands when mail fails): holds by construction; the booking commits whether or not the relay is
  up. Strained: QR-06 and S-03.02.04 say "nothing is retried". Retrying is a behaviour change a member can observe (a
  mail arrives later instead of never). It fits the defects rule only if B-11 ("member left with no cancel link") counts
  as *blocking a task* (cancelling); that is a judgement to record as a `legacy-bug` difference, or retries are capped
  at **one attempt** (`max_attempts = 1`) to stay literal to legacy, keeping the outbox for its atomicity and logging.
  Either setting is one number; the design must pick one and list it in `docs/differences.md`.
- **QR-08**: each failed attempt logs one line (booking id, attempt, error class), never the body or token.
- **QR-09 / QR-10**: one booking ⇒ exactly one outbox row in the same transaction; the "one booking, one mail"
  concurrency test counts outbox rows and catcher messages. `SKIP LOCKED` prevents two loops sending one row twice.
- **QR-13 / S-03.02.05**: body stored as text; Nodemailer sets `text/plain; charset=utf-8`. Nodemailer adds Date,
  Message-ID and MIME-Version, which legacy lacks (B-22): a header difference to list (unobservable to most readers).
- **QR-15**: as above. **QR-17**: link rendered from configuration at enqueue. **QR-21**: health checks the database
  and `transporter.verify()`; the outbox backlog (oldest pending age) can also be reported but must not be the test.
- **S-03.02.01..03**: content unchanged; only the moment of sending moves.

#### Costs
- Build: one migration, the loop (or pg-boss wiring), shutdown handling (stop claiming, finish the current send),
  ~1–2 days with tests. Run: a poll query every few seconds on an idle table; negligible.
- Test: integration tests need a controllable SMTP stub (e.g. `smtp-server` package) for TLS, auth and failure; E2E
  specs need a "wait for mail" helper with a timeout (adds up to the poll interval per booking spec, ~1–3 s; with
  ~15 booking specs, under a minute of CI). The relay-down test is deterministic: book, assert page, assert row
  `pending`/`failed`.
- Learn: a newcomer must understand that "booked" and "mailed" are two steps, where the outbox is, and how to look at
  stuck rows (one SQL query, documented). The pattern is well known but more than a function call.

#### Risks and early signs
- **Mail arrives late or twice.** A crash after the SMTP accept but before marking `sent` resends (at-least-once).
  Shown early by an integration test that kills the send between accept and update; mitigated by marking `sending`
  first and never retrying a row in `sending` older than X without logging it.
- **Parity flakiness**: specs that read the catcher too early. Shown by the first booking spec run three times on the
  new app; the driver's mail wait must be the same bounded poll on both applications.
- **Silent backlog** if the loop dies: rows stay `pending` while pages say "sent". Shown by a health field / log
  line for oldest pending age; an integration test that stops the loop and checks the log.
- **Scope creep / economy**: retries, back-off and a status table are not asked for by any story if the design keeps
  QR-06 literal; a reviewer may call it built beyond scope. Shown at the design attack.
- Several app instances: safe with `SKIP LOCKED`; nothing is deployed in this run, so untested beyond one process.

#### Cost of reversing it later
Moderate-low. Switching to sending inside the request means: call the same render + Nodemailer function after the
booking commits, drop the loop and the migration (a new migration removing the table), and remove the mail-wait
helper's longer timeout. Booking and cancel code, templates, transport settings and health check stay. Moving the
other way later (to a separate worker or a hosted queue) is also cheap, because the outbox row is the contract.

### DR-07 alternative c: Hand the mail to an external mail service's HTTP API

#### What it is
- The server does not speak SMTP. A booking calls one module, `mail/sendConfirmation`, which POSTs the message
  over HTTPS to a hosted transactional-mail service with its maintained Node client: Amazon SES v2 via
  `@aws-sdk/client-sesv2` (`SendEmailCommand`, "Simple" or "Raw" content), or Postmark via the `postmark` package.
  One provider is chosen in the record; the module hides it behind `send({to, from, subject, text})`.
- Credentials (API key / IAM key, region) come from environment variables; none are in the repository (QR-18).
  The `From` is the `mail_from` setting read at send time (S-04.01.03); the cancel link uses the configured site
  address (QR-17). The body is built by one pure function, unit-tested line by line (S-03.02.02).
- The call is made after the booking transaction commits, awaited with a short timeout; any error or timeout is
  logged as one line (QR-08) and swallowed; the page shows the normal confirmation (QR-06, S-03.02.04). No queue,
  no retry, no outbox table.
- Local runs and CI cannot reach a real provider and the parity suite reads mail from a mail catcher (Mailpit).
  So a second adapter, selected by `MAIL_TRANSPORT=catcher`, sends the same message by SMTP to Mailpit
  (`nodemailer`). Production uses `MAIL_TRANSPORT=api`. Alternatively a small fake HTTP endpoint mimicking the
  provider API could forward to Mailpit; either way the parity suite never exercises the production path.
- Health (QR-21): `/health` checks the database and calls a cheap authenticated provider endpoint (SES
  `GetAccount`, Postmark `GET /server`) with a timeout; with the catcher adapter it opens an SMTP connection.

#### How it meets the requirements
- QR-06, S-03.02.04: met as above (failure does not undo the booking; nothing retried). The log line is an
  approved addition already in QR-08.
- QR-15: HTTPS with an API key is encrypted and authenticated by construction, with no "when the relay offers
  it" case. But QR-15's stated test (a test SMTP server offering STARTTLS is upgraded and authenticated) does not
  apply to the production path; the QR text and test would have to be rewritten for HTTPS, or the test only
  covers the catcher adapter, which is not what production uses. Strains QR-15 as written.
- QR-21: met, but "mail relay reachable" becomes "provider API answers"; an outage or throttling at the
  provider makes the application report unhealthy.
- S-03.02.01/02/03, S-04.01.03, QR-13, QR-17: met; content is ours.
- S-03.02.05 strained: providers add Date, Message-ID, MIME-Version and a Content-Transfer-Encoding, encode a
  non-ASCII subject, and set the envelope sender (Return-Path) to the provider's bounce domain. These are
  observable differences from legacy (legacy has no Date, B-22; Return-Path www-data@host). They would need
  `approved-change` or `legacy-bug` entries, and parity can only see the catcher adapter's headers, not the
  provider's, so the difference cannot be shown in a test.
- From address: the provider refuses to send from an unverified sender domain; `mail_from` changes made in the
  database (S-04.01.03, S-04.02.x settings) fail silently unless the new domain is verified at the provider.
- QR-09: one mail per booking holds because the send follows the single committed insert.

#### Costs
- Build: small client code, plus a second adapter and the switch between them; about the same as SMTP alone
  plus one adapter. Provider account, sender-domain verification (SPF/DKIM DNS) and sandbox exit are operator
  work outside this run (an `operator-request`), and nothing is deployed here, so the production path is never
  run end to end in this run.
- Run: a per-message fee and a vendor account/contract; an outbound HTTPS dependency instead of a local relay.
- Test/CI: no extra CI minutes (CI uses Mailpit); an integration test of the API adapter needs a mocked HTTP
  server (e.g. `msw` or `nock`), which tests our request shape, not the provider's behaviour.
- Learning: a newcomer must understand two transports, the env switch, and the provider's console for bounces
  and suppression lists (a suppressed address silently gets no mail).

#### Risks and early signals
- Production path untested by parity: shown early by any difference between the mock's expectations and the
  provider's real response; only a staging send would reveal it, which this run cannot do.
- Suppression/sandbox/unverified sender silently drops mail: shown by provider-console metrics; no in-app signal
  beyond the error log, and suppression is often a 200 response with no error.
- Header and envelope differences (S-03.02.05): shown at once by comparing a provider-delivered raw message with
  the legacy one; requires a real account.
- Health flapping on provider throttling: shown by health-check failures under rate limits.
- Data exposure: member email addresses and names leave the organization to a third party, a new processing
  question for the owner (a `req:question`), not present in legacy.

#### Cost of reversing it later
Low in code: the module boundary means a switch to SMTP replaces one adapter, the health probe and the env
variables (a day). Higher outside code: provider contract, DNS records (SPF/DKIM) and bounce handling set up at
the vendor would have to be redone for the new relay, and the QR-15 and differences entries rewritten again.

## Appendix B: the attack

Written by a subagent that wrote none of the alternatives; it names the requirements it tested each against.

### DR-07 attack: how the confirmation mail is sent

Attacker read: `brief.md`, `alts/DR-07-a.md`, `-b.md`, `-c.md`; in `build-1` (`main`): `requirements/requirements.md`
(F-03.02, S-03.01.11/12, S-04.01.03/06/10, B-10/11/17/22, Q-12/13/16), `docs/quality-requirements.md` (QR-06, -08,
-09, -13, -15, -17, -18, -21), `docs/domain-briefing.md` (A8-A9). Legacy source not opened. Severity: fatal / serious / minor.

#### Findings that hit every alternative

- **X1 (serious; S-03.02.05, B-22, B-17, defects rule).** All three send through Nodemailer or a provider, which add
  Date, Message-ID, MIME-Version and Content-Transfer-Encoding, RFC 2047-encode the subject and change the envelope
  sender. None of these is a data-loss/exposure/blocking defect, so "incidentally fixes B-22/B-17" is not allowed under
  the defects rule; they are not floor or appearance items either. As written each is a *regression* to be listed with a
  recommendation, not an `approved-change`/`legacy-bug`. None of the alternatives counts the work to avoid this
  (e.g. Nodemailer's `raw` message option with an explicit `envelope`, which can reproduce legacy's header set) or the
  owner decision it otherwise needs. A also mislabels the result "listed in differences" without a permitted kind.
- **X2 (minor; S-03.02.05 line 3).** Legacy's received body ends "Staff Development" + empty line with CR LF. None says
  how the trailing empty line survives the library's normalisation; a body-equality parity spec will show it at once.
- **X3 (minor; S-04.01.03 inferred).** A missing `mail_from` must still send "with an empty From line". No alternative
  states what its library does with no `from` (Nodemailer sends `MAIL FROM:<>` and omits the header; SES/Postmark
  reject the call). Untested edge in all; fatal-looking for C (below).
- **X4 (minor; QR-15, QR-18).** The QR-15 test with a self-signed STARTTLS certificate needs `tls.rejectUnauthorized:
  false` or a test CA. If that becomes a setting, it is a new unsafe-if-misused option; none says how it is kept out of
  non-test configuration.
- **X5 (minor; QR-21).** `verify()` (or a provider call) on every health probe opens a session and, with credentials,
  an AUTH each time; a frequent probe can hit relay rate limits or auth lockouts and make health flap. None sets a probe
  interval or cache.

#### Alternative a: send in the request after commit, log failure, no retry

- **a1 (serious; S-03.02.04, B-11, defects rule).** Keeps B-11 (page says "sent", member has no cancel link). The
  alternative itself concedes this may be "blocking a task" (cancelling); if the design or owner decides it is, a is
  wrong by construction, not by a setting. It defers the judgement to owner-decisions rather than making it, which
  the defects rule asks the build to do. (Reversal cost is honestly stated as low.)
- **a2 (minor; QR-06, S-03.01.11).** Booking latency is bounded only by three Nodemailer timeouts (Nodemailer's own
  defaults are 2 min connect / 30 s greeting / 10 min socket, so "a few seconds" must be set on all three, plus DNS
  lookup time which none of them caps). The figure is "set in this record" but not given. A socket timeout after the
  relay accepted DATA logs a failure for a mail that was sent; harmless but makes the QR-08 log misleading.
- **a3 (minor; QR-06 test).** "Closed port" proves only fast refusal; the hang case needs the blackhole test a lists
  under risks but not under tests. Add both or QR-06 is shown only for one failure mode.
- **a4 (minor; QR-09).** "One mail" under concurrency relies on DR-for-QR-09 rejecting the second insert before send;
  correct only if the uniqueness rule is enforced by the database at commit, which is outside this record.
- Claims checked: opportunistic STARTTLS by default (`ignoreTLS:false`), `requireTLS` refusal, `verify()` doing
  connect/EHLO/AUTH: correct. "Same shape as legacy" correct. "B-22/B-17 fixed" is not permitted as stated (X1).

#### Alternative b: transactional outbox with a background sender

- **b1 (fatal unless retries = 1; QR-06, S-03.02.04 "nothing is retried").** Retrying contradicts a legacy quality
  requirement as written. Recording it as a `legacy-bug` needs a legacy pin spec that shows B-11 on legacy, which needs
  control of the relay (B-11: "not run"), so the fix would have to be `unobservable-fix` with reviewer agreement - b
  does not count that. With `max_attempts = 1` the outbox's main benefit is gone and only its cost remains.
- **b2 (serious; S-03.02.01 "exactly one mail", QR-09).** At-least-once delivery: crash after SMTP accept and before
  `sent` resends. The proposed `sending` mark turns it into at-most-once with stuck rows needing manual SQL. Either
  way "exactly one" is not guaranteed; a's send-once also is not, but b adds a new duplicate path legacy lacks.
- **b3 (serious; QR-08 "nothing else is kept beyond the records the pages create", Q-16).** The outbox table keeps the
  recipient, rendered body and cancel link (the cancel credential, whatever Q-13 decides) indefinitely. That is
  new kept data and a stored copy of the cancel secret; no retention or purge is designed.
- **b4 (serious; parity, S-03.02.01 third criterion, S-03.03.02 "no mail is sent").** Every "no mail is sent"
  spec (refused booking, cancellation, closed) must wait at least one poll interval plus send time on the new app
  before concluding absence, or it passes vacuously; the 1-3 s/spec estimate covers only positive waits. Bite checks
  (stage 9.3) on these specs become timing-sensitive.
- **b5 (serious; S-03.01.11 page text).** The page says "A confirmation has been sent" before any send is attempted;
  legacy at least attempted hand-over in the request. b's claim that legacy `sendmail` is "also asynchronous" is
  unsupported by the documents read (they say only that mail is handed to the server's mail program, S-04.01.10).
- **b6 (serious; economy).** pg-boss vs a hand-written ~60-line loop is left undecided; the economy rule forbids hand-
  writing what a named library does, and pg-boss brings its own schema and maintenance jobs. Retries, back-off,
  status, shutdown draining and a `drainOnce()` hook are asked for by no story or QR (b admits this).
- **b7 (minor; S-04.01.03 "read when the mail is sent").** Rendering at enqueue reads `mail_from` at booking time;
  equal in practice, different in letter.
- Claims checked: `FOR UPDATE SKIP LOCKED` prevents double claim: correct. "~1-2 days" omits b2-b4 work.

#### Alternative c: external mail service HTTP API

- **c1 (fatal; QR-15 as written, parity constraint).** The production path (HTTPS API) is never exercised by the
  parity suite or the QR-15 test (STARTTLS on an SMTP server); only the catcher adapter is. The QR would have to be
  rewritten, and the shipped path is tested only against a mock of our own request shape.
- **c2 (fatal; constraints, inputs).** Needs a vendor account, sender-domain verification (SPF/DKIM) and sandbox exit,
  none possible in this run (nothing deployed; operator cannot be waited on). The application cannot send a real mail
  in any environment this run builds.
- **c3 (serious; S-04.01.03, S-04.02.04).** Changing `mail_from` to an unverified domain, or leaving it empty, makes
  the provider refuse every mail; with QR-06 swallowing the error, bookings silently get no mail. Legacy sends anyway.
- **c4 (serious; exposure, defects rule spirit).** Member names, addresses and cancel links go to a third party,
  a new data flow legacy lacks; it needs an owner decision (c notes it) and is a feature legacy does not have.
- **c5 (serious; economy, "same problem the same way").** Two transports (API + Nodemailer SMTP) for one job; c is a
  strict superset of an SMTP sender. SMTP to a relay is the conventional choice; the QRs say "relay".
- **c6 (serious; S-03.02.05).** Provider-added headers and envelope (bounce domain) cannot be observed in any test
  (catcher adapter only), so the difference cannot be shown or pinned.
- Claims checked: SES v2 `GetAccount`, Postmark `GET /server` exist; suppression typically accepted then dropped
  later: plausible. "Reversal low in code" true; vendor-side reversal cost correctly flagged.

#### Worst finding per alternative
- a: keeps B-11 (no cancel link after a failed send) by construction and defers the defects-rule judgement (serious).
- b: retries contradict QR-06/S-03.02.04 as written, and a `legacy-bug` pin is not runnable on legacy (fatal unless
  retries = 1, which removes its benefit).
- c: the production send path is never run by parity or the QR-15 test and cannot be set up in this run (fatal).

## Appendix C: how the attack's findings on the chosen alternative are handled

- **X1 headers added by the library: adopted.** The mail is composed as a raw message with legacy's header set (To,
  Subject, From, Content-Type) and handed to nodemailer as `raw` with an explicit envelope. B-22 and B-17 are kept (low,
  no data loss). A spike confirms what the relay adds.
- **X2 trailing empty line: adopted.** The body is built with CR LF and ends "Staff Development" followed by an empty line,
  pinned by a unit test and the parity mail spec.
- **X3 empty `mail_from`: adopted.** The From header is written empty and the envelope sender is null (`<>`), as close as
  SMTP allows to legacy's server default. This is listed in `docs/differences.md` with the envelope-sender difference.
- **X4 test certificate: adopted.** The QR-15 test passes a test CA to the transport in the test only; no setting turns
  certificate checking off.
- **X5 health probe: adopted.** The relay check result is kept for 30 s.
- **a1 B-11 kept: adopted as the defects-rule judgement.** The member still has the booking and can be helped by the
  administrator; the task is not blocked by the application's data. The decision goes to the owner list.
- **a2 timeouts: adopted.** Connect 5 s, greeting 5 s, socket 10 s.
- **a3 blackhole test: adopted.** QR-06 is tested with a closed port and with a listener that never answers.
- **Spike S3 (after the attack): adopted.** A raw message is sent unchanged (spike `spike/mail-raw`). Two findings are added
  to the design: credentials configured imply TLS required and refusal when the relay does not authenticate (A24), and
  header values never carry a line break (A29).
- **Design attack F9, F10 (reviewer): adopted.** TLS is required by default. Health is unhealthy when the relay offers authentication and none is configured. Control characters in To and Subject become spaces, as legacy's `mail()` does. Only the sender setting is a fix.

## Change log

- Created in the design pull request.
- After approval: status line updated to record the operator's approval.
- After approval: the owner approved the envelope-sender difference as an `approved-change` on #197 (https://github.com/schraj/sem-1-app/issues/197#issuecomment-7489817736; D-19 in `docs/differences.md`). The decision and summary are unchanged; where the summary calls it "a regression with a recommendation", read `approved-change`. Entry 13 of `docs/design-changes.md`.
- After approval (answers round): the owner chose on #197 (https://github.com/schraj/sem-1-app/issues/197#issuecomment-7489817736) to have a failed send reported on the booking page ("The confirmation could not be sent to <email>."; `docs/system-design.md` A23, D-21, design-change entry 14). This record's decision and summary still hold as written: the send stays in the request after the commit, once, logged, never retried, with the same time limits; the summary's "revisit if … reported (B-11)" is answered by A23 and D-21, not by a new decision. No other way to cancel is added.
