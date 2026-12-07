# Attack on the draft design: the reviewer (Claude)

What was read: `docs/system-design.md` (branch `design/system-design`), DR-01 to DR-13 (decision, summary, and the
appendices where a finding needed them), `requirements/requirements.md`, `docs/quality-requirements.md`; the legacy source
at `cd6344d` (all of it: `login.php`, `signup.php`, `cancel.php`, `index.php`, `logout.php`, `includes/*`, `config.php`,
`setup/*`, `README.txt`); knowledge-base records R-200 and R-301. The running legacy application was not used.

Findings marked **(legacy source)** depend on reading the legacy code. Findings are ranked by severity.

Summary: 0 critical, 2 high, 12 medium, 8 low.

---

## High

### F1: The sign-in limits are check-then-act, so a burst of concurrent attempts gets past both of them
- **Where:** A3, A4, A2; DR-10; QR-14.
- **What is wrong:** the statements leave a gap, and a build could meet them and still do harm. A3 says "each wrong
  password for an existing, unlocked account adds one" and A4 says "once the address passes the limit … its attempts are
  refused". Neither says *when* the attempt is counted relative to the password check. The natural build, which DR-10
  describes and spike S2 confirmed, reads the limiter and the account row, then verifies, then counts the failure. N
  concurrent attempts all read "not blocked / not locked" before any of them is counted. Legacy has the same race
  (`login.php:12-26`, SELECT and then UPDATE) **(legacy source)**, but the floor applies whatever legacy does.
- **Breaks:** floor "sign-in attempts limited" (QR-14); A3 and A4 [commitments].
- **Severity:** high.
- **Scenario:** an attacker opens 500 connections from one address and posts 500 guesses for `anna.berg@example.org` at
  the same moment. Every request passes the limiter read (0 failures) and the lock read (`failed_logins` 0). argon2's
  thread pool works through them in a few seconds. All 500 passwords are tried, then the counters show 500 and 30+.
  The next burst can start as soon as the block ends, or straight away from another address.
- **Fix:** before any verification, consume one point from the address limiter and claim the account attempt atomically
  (a conditional `UPDATE … RETURNING`, or a row lock), then give the points back on success. State this order in A3 and
  A4, and add a concurrent-burst integration test.

### F2: B-14 is classed `legacy-bug`, but no spec can show it on legacy
- **Where:** section 14 table (B-14 → `legacy-bug`); A13; QR-02.
- **What is wrong:** the difference has the wrong kind. A `legacy-bug` needs a spec on the legacy side that pins what
  legacy does, and the spec reads results only as a user would. The dietary note is never shown: not on a page, not in
  the mail (S-03.01.07 AC 3; B-14 itself says "Only visible in the database"). A legacy spec therefore cannot see a
  split character. The defect is established from the code (`signup.php:21`, `substr($dietary, 0, 200)`)
  **(legacy source)**, so `unobservable-fix` is the kind the rules allow. That kind also needs a reviewer's agreement
  before merge, which the current class skips.
- **Breaks:** the allowed-differences rule (`legacy-bug` needs a legacy pin; `unobservable-fix` needs reviewer
  agreement).
- **Severity:** high.
- **Scenario:** in stage 7 the builder must write a legacy pin for B-14. It can only read the database (which the
  driver rules forbid), or the pin asserts nothing. The exceptions file then holds an entry whose pin does not test
  what it names.
- **Fix:** reclass B-14 as `unobservable-fix`, citing `signup.php:20-21`, with the reviewer's agreement recorded.

---

## Medium

### F3: Matching email without regard to case, then taking the lowest id, picks a different account than legacy does
- **Where:** A2 ("compared without regard to case; where several match, the lowest id is used"); B-05
  (`unobservable-fix`); DR-03 Appendix C.
- **What is wrong:** fixing B-05 changes *which* account signs in, not only whether one can. Legacy compares the
  lower-cased input with the stored email byte for byte (SQLite `=` is BINARY; `login.php:9-14`) **(legacy source)**, so
  a lower-case row always wins over a mixed-case row. The new rule takes the lowest id among all rows that match without
  regard to case.
- **Breaks:** the first priority, and the defects rule: the fix must not take away a task legacy allows.
- **Severity:** medium.
- **Scenario:** an administrator added `Anna.Berg@example.org` (id 3, a stale row legacy could never sign into) and
  later `anna.berg@example.org` (id 9, the real account). On legacy Anna signs into id 9. On the new application her
  password is checked against id 3 and fails. Her wrong attempts then lock id 3, and she can no longer sign in at all.
- **Fix:** prefer an exact match on the lower-cased input, and fall back to a match without regard to case only when
  there is none. Alternatively, refuse at sign-in, with the failure message, when the match without regard to case is
  ambiguous. Say which in A2.

### F4: A7's list of forbidden destination shapes misses two backslashes
- **Where:** A7 [commitment]; B-01 (`legacy-bug`).
- **What is wrong:** a build could meet the statement and still do harm. A7 rejects a destination that has a scheme,
  begins with `//`, or begins with a slash and a backslash in either order. It does not reject `\\evil.example`, which
  browsers parse like `//evil.example` for http(s) bases. Express 5's `res.redirect` happens to percent-encode `\`, but
  A7 is meant to protect on its own, and a build that writes `Location` directly (or a later framework change) satisfies
  A7 and opens the redirect again.
- **Breaks:** A7 / B-01 fix [commitment].
- **Severity:** medium.
- **Scenario:** `/login.php?next=%5C%5Cevil.example/login` with a raw `Location` header. The member signs in and lands
  on `evil.example`.
- **Fix:** state the rule positively: the destination must begin with a single `/` that is not followed by `/` or `\`,
  or be a relative path with no `\` and no scheme. Reject any `\` in the first two characters.

### F5: A8 does not say what "another origin" is compared with, or what happens with `Origin: null` or with no header
- **Where:** A8 [commitment]; QR-24; section 8.
- **What is wrong:** there is a gap, and the statement cannot be attacked as written.
  1. The comparison base is unstated. If it is the `Host` header, it conflicts in spirit with A17 and breaks behind a
     proxy. If it is the configured site address, then reaching the application under any other name (`127.0.0.1` with
     `SITE_URL=http://localhost:…`, or an E2E `baseURL` that differs) makes every sign-in, booking and cancel fail. That
     is a newcomer trap.
  2. `Origin: null` is sent by sandboxed frames, by `data:` documents and after some cross-origin redirects. Whether
     "null" "names another origin" is unstated. In a browser without `Sec-Fetch-Site` (Safari before 16.4) the check
     then rests on SameSite alone, and sign-in CSRF needs no cookie at all.
  3. What the user sees on a refusal (status, page, wording) is unstated, although the floor makes it a listed,
     user-visible difference.
- **Breaks:** QR-24 / A8 [commitment]; the rule that statements carry every condition a reviewer needs.
- **Severity:** medium.
- **Scenario:** an attacker's sandboxed iframe auto-posts the sign-in form with the attacker's credentials. An older
  Safari sends `Origin: null` and no `Sec-Fetch-Site`. A build that treats `null` as "no origin" accepts it, and the
  victim is signed in as the attacker, so their next booking and dietary note land in the attacker's account (the
  harm QR-24 names).
- **Fix:** compare against the origin of the configured site address. Refuse when `Origin` is present and not equal to
  it (`null` included). Name the refusal response. Make the start-up check or the README warn when the address in use
  differs from the configured one.

### F6: Keying the per-address limit on the full IPv6 address lets one host rotate past it
- **Where:** A4 [commitment]; DR-10 (raised in its own attack as "minor" and not answered in Appendix C).
- **What is wrong:** a build could meet the statement and still do harm. A client with IPv6 usually holds a /64 or more
  and can draw a new source address for each attempt. A4 then never sees a second failure from the "same address", and
  QR-14's purpose (an unknown address cannot be tried without limit; password spraying is held back) is defeated. The
  same rotation also takes away the bound on argon2 work per client.
- **Breaks:** QR-14 (floor), A4.
- **Severity:** medium (nothing is deployed, but A4 is a commitment and the design keeps the gap on purpose).
- **Fix:** key IPv6 clients by their /64 (and IPv4 by the full address), and say so in A4. Add a unit test for the key
  function.

### F7: `TRUST_PROXY` is a trap both ways: unset, a TLS proxy stops all sign-ins; set to `true`, anyone can bypass A4
- **Where:** section 6.3 (`TRUST_PROXY`), A4, A6 ("`Secure` when the site address is https"), A15.
- **What is wrong:** this is a newcomer trap, and a statement can be met while doing harm.
  1. With an https site address, A6 makes the cookie `Secure`. Behind a TLS-terminating proxy without `trust proxy`,
     `express-session` sees an insecure connection and silently sets no cookie. Nobody can stay signed in. The page
     shows the sign-in form again with no error and nothing in the log.
  2. The variable takes "Express `trust proxy` value". `TRUST_PROXY=true`, the common copy-paste value, makes `req.ip`
     the left-most `X-Forwarded-For`, which the client controls. Each attempt can then claim a new address, and A4 is
     void.
- **Breaks:** A15 (no unsafe default / safe configuration), A4, A6.
- **Severity:** medium.
- **Scenario:** an operator puts the application behind nginx with `SITE_URL=https://…`. Sign-in "does nothing". They
  set `TRUST_PROXY=true`, which fixes it and also turns off the address limit.
- **Fix:** accept only a hop count or a list of proxy addresses, and refuse `true` at start (A15). Log a warning at
  start when the site address is https and no proxy is trusted. Say both in A4 and A6.

### F8: A shared-address block refuses correct passwords for everyone behind it, and nobody can tell or clear it
- **Where:** A4, A19, DR-10 summary ("staff behind one shared address share the limit"), DR-08 (unlocking by SQL does
  not clear it), S-04.02.05.
- **What is wrong:** the design adds a new way for a member to be blocked from a task legacy allows, and leaves no
  diagnosis or remedy. The floor allows the limit itself, not an undiagnosable one. A blocked attempt "looks exactly
  like any failed attempt", the log line is an ordinary 200, and the administrator's documented remedy
  (`failed_logins = 0`) does nothing.
- **Breaks:** first priority (a member who could sign in on legacy cannot); S-04.02.05 (the administrator can let a
  locked-out member sign in).
- **Severity:** medium.
- **Scenario:** behind a campus NAT, one script or one disgruntled colleague makes 30 failed attempts every 15 minutes.
  Every member of staff on campus is then told their password "does not match our records" all day. The administrator
  resets their counts with no effect and finds nothing in the log that explains it.
- **Fix:** log a distinct line (without the email) when an address is blocked. Document the SQL that clears an address's
  row in the README next to the lockout instructions. Consider counting per address and email pair, with a far higher
  address-only ceiling.

### F9: With the defaults, mail can go unauthenticated to a relay that offers authentication, and in clear after a STARTTLS strip
- **Where:** A24 [commitment], section 6.3 (`SMTP_REQUIRE_TLS=false`, `SMTP_USER` unset), DR-07, QR-15.
- **What is wrong:** the floor says "mail is sent over an encrypted, authenticated connection where the relay offers
  one". A24 authenticates only "when credentials are configured". With the shipped defaults, a relay that advertises
  AUTH gets unauthenticated mail with no error, and health reports 200. Opportunistic STARTTLS with
  `requireTLS=false` and no credentials also lets an on-path attacker strip STARTTLS and read the mail. That mail
  carries the cancel token, which A11 treats as the only key to a booking.
- **Breaks:** QR-15 / floor; A15 (no unsafe default).
- **Severity:** medium.
- **Scenario:** the operator fills in `SMTP_HOST` only. The relay offers STARTTLS and AUTH. Mail flows unauthenticated
  (and in clear once an attacker strips STARTTLS), and every token can be read and used to cancel.
- **Fix:** when the relay advertises AUTH and no credentials are configured, health reports 503 and start-up warns.
  Make TLS required by default and let the local and CI configurations (Mailpit) turn it off, as A15 already does for
  other weakened values.

### F10: A29's `unobservable-fix` for header line breaks rests on a wrong premise, and leaves legacy's observable subject undefined
- **Where:** A29 [commitment]; section 14 row "Line breaks in mail header values (A29) … `unobservable-fix`".
  **(legacy source)**
- **What is wrong:** the difference is classed on a false premise, and the kept behaviour is unspecified. The table says
  "a title or name could add mail headers" in legacy. The name never goes into a header (`signup.php:50-61`: To is the
  bare email, the name is only in the body). The title goes only into the Subject, which legacy passes as `mail()`'s
  `$subject` argument. PHP's `mail()` replaces control characters in To and Subject with a space, except a CRLF followed
  by white space (`ext/standard/mail.c`; from general knowledge of PHP's source, not run here). So legacy is not open to
  injection through a title or name. Its only unsanitised header is From, from the `mail_from` setting, which an
  administrator writes. What legacy does show is a subject in which a line break or tab in the title has become a
  space. A29 says only "no header value carries a line break", so a build may drop the character, strip the rest of the
  line, or refuse to send, each of which differs from legacy in what the reader sees.
- **Breaks:** A25 / first priority (subject as legacy has it); the `unobservable-fix` rule (the defect must be
  established from legacy code, and here the code shows the opposite for title and name).
- **Severity:** medium.
- **Fix:** A29 should state that control characters in the subject and the recipient become a space, as legacy's
  `mail()` does. The `unobservable-fix` row should cover only `mail_from`, or be dropped if that is judged
  administrator-only.

### F11: B-19 is classed `legacy-bug`, but its only legacy pin is a URL whose new behaviour belongs to B-21
- **Where:** section 14 (B-19 → `legacy-bug`), A22, QR-07. **(legacy source)**
- **What is wrong:** the difference cannot be tested as its class claims. A `legacy-bug` pins legacy's behaviour beside
  the spec for the new behaviour of the same case. From legacy's pages, an unhandled error can only be triggered through
  `GET /includes/header.php` or `/includes/footer.php` (R-200). The waiting-list path needs a settings change and the
  removed-account path needs a database change, and specs may make neither (R-301). On the new application those
  include addresses are 404 under B-21, not "500 with a complete page", so the pair does not describe one behaviour.
  The new behaviour of A22 can only be shown by an integration test.
- **Breaks:** the allowed-differences rule.
- **Severity:** medium.
- **Fix:** reclass B-19 as `unobservable-fix`, established from `signup.php:36-37`, `signup.php:46-47` and R-200/R-301,
  with reviewer agreement. Keep the include-file pin under B-21 only.

### F12: The proposed class for B-10 (`unobservable-fix`) contradicts that class's definition
- **Where:** section 10 "Races", section 14 (B-10 "open, #137"), section 15.
- **What is wrong:** an `unobservable-fix` is allowed "only where legacy cannot be made to show the defect from its
  pages". R-150 showed it from legacy's pages: six parallel sessions produced two bookings and two mails. That rules the
  class out. A flaky pin is not a reason to use a class whose condition fails, and the brief forbids retries. Leaving
  the class open until stage 9 lets stage 7 skip a legacy spec that the correct class (`legacy-bug`) needs.
- **Breaks:** the allowed-differences rule; the parity no-retry rule (the conflict must be raised, not absorbed).
- **Severity:** medium.
- **Fix:** decide now. Either write a deterministic legacy pin (for example, many sessions in one burst, asserting only
  "at least one duplicate pair over K bursts", with the counts recorded and raised as a question item), or ask the
  operator for a ruling on #137. Do not plan on `unobservable-fix`.

### F13: The `legacy-bug` pin for cross-site booking (B-16) depends on the browser's cookie default
- **Where:** section 14 (B-06 sign-in and B-16 → `legacy-bug`), A8, QR-24.
- **What is wrong:** the class claims a test that may not be possible. Legacy's `PHPSESSID` has no `SameSite`
  attribute. Chromium treats such a cookie as `Lax`, with a two-minute "Lax+POST" exception for fresh cookies, so a
  cross-site POST to `/signup.php` from a Chromium spec carries the session only within two minutes of sign-in. That
  is timing-dependent, and without retries it is flaky. Firefox and WebKit behave differently. The design names no
  browser project for these pins. The sign-in and cancel pins need no cookie and are not affected.
- **Breaks:** the allowed-differences rule (a stable legacy pin); no retries.
- **Severity:** medium.
- **Fix:** name the browser the B-16 pin runs in (one without Lax-by-default, such as Firefox), or class B-16 as
  `unobservable-fix` from `signup.php:82-87` and `includes/common.php:4`.

### F14: The floor "no stylesheet or image request fails" is broken by `/favicon.ico`, and the planned test will not see it
- **Where:** A30 [commitment], QR-23, section 6.1 ("anything else → 404"), section 7 ("no images"), CSP in 13.1.
- **What is wrong:** the requirement cannot be met as designed, and its test cannot see the failure. Browsers request
  `/favicon.ico` for every page, which is an image request. The new application answers 404. Headless Chromium under
  Playwright normally does not make that request, so QR-23's E2E test passes while every real visit has a failed image
  request. A `data:` icon is blocked by `default-src 'self'`, and that is a CSP violation in the console.
- **Breaks:** QR-23 (floor), A30.
- **Severity:** medium.
- **Fix:** serve a small icon from `/assets/` with a `<link rel="icon">` (a new file, not a legacy image), or answer
  `/favicon.ico` with 204. Make the test request the icon explicitly.

---

## Low

### F15: Every visit without a cookie writes a session row to PostgreSQL
- **Where:** A6 ("every first visit sets it"), DR-05 Appendix C (`saveUninitialized: true`), A19.
- **What is wrong:** keeping legacy's "cookie on first visit" (S-04.03.04, not something a user acts on) is done with a
  database insert per cookieless request. Crawlers, link scanners in mail clients, or a loop of `curl /` create rows
  without bound for 24 minutes each.
- **Breaks:** economy; A19 ("keeps only session rows") without a bound.
- **Severity:** low.
- **Fix:** set the cookie without storing a row until something is written to the session, or rate-limit anonymous
  session creation.

### F16: A cookie named `id` overrides the cancel token
- **Where:** A11, section 6.1 (cancel row), DR-11.
- **What is wrong:** keeping "cookie before form before address" for a new, secret value adds an injection path that has
  no parity value once numbers stop working. Any page that can set a cookie for the host (a sibling subdomain, or
  another port on the same host, since cookies ignore ports) can make every cancel link the victim opens answer "could
  not be found". The victim is then blocked from cancelling.
- **Breaks:** defects rule (blocks a task); economy.
- **Severity:** low.
- **Fix:** read the token from the form on POST and from the address on GET only, and list the cookie-precedence change
  as part of the B-08 difference.

### F17: "Trimmed" and "lower-cased" are not legacy's operations
- **Where:** A2, A13. **(legacy source)**
- **What is wrong:** PHP's `trim` strips only space, `\t`, `\n`, `\r`, `\0` and `\x0B`. PHP 7.4's `strtolower` changes
  ASCII only. JavaScript's `trim` and `toLowerCase` also strip NBSP and U+2028 and lower-case non-ASCII letters, and
  they leave `\0` in place. The email offered again after a failure (S-01.01.02, which a user sees) and the stored note
  differ for such input.
- **Severity:** low.
- **Fix:** state the character sets in A2 and A13 and use one helper.

### F18: B-20's version banner and cookie flags are classed `legacy-bug`, but a user cannot observe them
- **Where:** section 14 (B-20 → `legacy-bug` for the banner and the flags).
- **What is wrong:** a response header or a cookie flag is not something a user can read, so no driver can pin it on
  legacy. Dropping Apache's or PHP's banner also does not lose, corrupt or expose data. It is an internal no user can
  observe ("exact is not expected"), or it belongs under the floor.
- **Severity:** low.
- **Fix:** do not list the banner. List the flags with the QR-24 floor difference as `approved-change`, or as
  `unobservable-fix` with reviewer agreement.

### F19: The administrator's SQL changes in ways that are not listed
- **Where:** section 5, DR-03 ("so that the administrator's SQL reads the same"), S-04.02.01, S-04.02.03.
  **(legacy source)**
- **What is wrong:** the change is not listed and has no allowed kind:
  - `password` becomes `password_hash` (listed with B-03).
  - `created_at`, `last_failed` and `last_login` change from epoch integers to `timestamptz`.
  - `description`, `start_time`, `room` and `department` refuse an explicit `NULL` that legacy stores and shows as
    blank (`schema.sql:24-26`).
  - What an administrator puts in `password_hash` when inserting an account, before running the script, is not stated.
    If a stray plain-text value makes argon2 verification throw, the result is an A22 500 rather than the failure
    message, and that shows the account exists.
- **Severity:** low.
- **Fix:** list the administrator-side changes once. Treat a hash that cannot be read as a failed sign-in (A2).

### F20: Some statements fail the level test
- **Where:** A32 ("repository modules"), A33 ("the one transaction helper"), A36 ("one form-reading helper"), A13 (the
  200-byte figure is written into the statement), A16 and A21 (environment variable names).
- **What is wrong:** moving SQL into a new module, or renaming a helper, makes A32, A33 and A36 untrue. That is the
  brief's own test of level. A13 repeats a figure that should be cited.
- **Severity:** low.
- **Fix:** restate them as behaviour (for example, "every query is parameterised and every database access goes through
  one reviewed layer") and cite the figures.

### F21: `ALLOW_SAMPLE_DATA` is not in A15's list of values allowed only in the E2E and local configurations
- **Where:** A15, section 5 (sample-data script), section 6.3.
- **What is wrong:** the sample-data script empties all four tables and loads accounts with published passwords. A15
  limits "values that weaken a protection" to the E2E configurations but does not name this one. A checked-in
  `.env.example` or compose file with `ALLOW_SAMPLE_DATA=yes`, copied to a live install, wipes the data on one
  mistaken command.
- **Severity:** low.
- **Fix:** name it in A15, and keep it out of `.env.example`.

### F22: A11 says the clear token "exists only in the mail", but the cancel page carries it too
- **Where:** A11.
- **What is wrong:** the token is in the cancel page's hidden form field, in the hydration props and in the browser's
  history. The statement is untrue as written, and it hides what `no-store` and the referrer policy are there to
  protect.
- **Severity:** low.
- **Fix:** say "the clear token is never stored by the application and is written only into the mail and into the
  cancel page sent to its holder".

---

## Statements tested and found sound

- **A1:** matches `require_login` (`common.php:36-41`) and the destination built from `REQUEST_URI`, including the POST
  case that lands on the list (B-07 kept).
- **A3:** apart from F1, the lock arithmetic, not counting while locked, re-lock after expiry and clearing only on
  success all match `login.php:17-31`.
- **A5:** sound against S-01.01.08 and S-01.02.01.
- **A9 and A10:** the order (exists → closed → duplicate → capacity with `>`, waiting list only when over) matches
  `signup.php:16-43`. The lock, with "now" read after it, closes B-10's capacity race.
- **A12:** sound.
- **A13:** apart from F17, the trim-then-cut order matches `signup.php:20-21`.
- **A14:** sound.
- **A16:** sound.
- **A17:** sound. The double slash of B-15 is kept correctly.
- **A18:** sound. The spike's CSP is consistent with it.
- **A20:** sound.
- **A21:** sound against `common.php:6-13`.
- **A22:** sound as behaviour; the class is in F11.
- **A23:** sound against `signup.php:61-63`.
- **A25:** sound.
- **A26:** sound. The closing instant (midnight of the day before plus elapsed hours) matches `signup.php:16`, the
  `Europe/London` default matches `common.php:26`, and the empty or unknown zone falling back to UTC matches the
  container.
- **A27:** sound.
- **A28:** sound.
- **A31:** sound.
- **A34:** sound.
- **A35:** sound.
