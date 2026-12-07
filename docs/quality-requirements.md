# Quality requirements

True at: legacy commit `cd6344d` (schraj/seminars-legacy); requirements as published in this repository's issues
(`requirements/requirements.json`). Written for the build scope (the whole application: signing in and out, the
seminar list, booking with its confirmation mail, cancelling) and its foundation.

What legacy guarantees that is not a user action, plus the operator's floor for security and operation. Each item says
how it was observed and which test will hold it; the tests carry the item's number in their titles (`[QR-07]`), and
`docs/trace.md` lists them. **A quality requirement whose test does not exist at the end of the run is reported as not
met.**

Evidence references: `file:line@cd6344d` is the legacy code; `R-nnn` is a record in the knowledge base
(`schraj/sem-1-notes`, `records/`) of what was observed on the running legacy application.

Kinds: **legacy** = legacy has it and the new application keeps it; **fix** = legacy has a defect that the defects rule
says to fix (listed in `docs/differences.md`); **floor** = the operator's floor for security and operation (an
`approved-change` where a user can observe it).

## Time and dates

- **QR-01 One site time zone (legacy).** Every date and time the application computes or shows ("today" for the list,
  the closing instant of a booking, the dates on pages and in the mail) is computed in one configured time zone,
  `Europe/London` by default, whatever the server's own clock zone is.
  Observed: `includes/common.php:26@cd6344d`; the legacy container runs with `date.timezone = UTC` while the pages show
  London dates (R-001 item 2). Test: unit tests of the date rules at instants where the UTC date and the London date
  differ; an integration test of the list at such an instant.

## Limits and data kept

- **QR-02 Dietary note limit (legacy limit, fix of a split character).** The dietary note is trimmed and kept to at
  most 200 bytes of UTF-8; longer text is cut silently, as legacy cuts it. Legacy can cut in the middle of a character
  and store half of it (`signup.php:20-21@cd6344d`, B-14); the new application cuts back to the last whole character
  within the 200 bytes. Test: unit test of the cut (ASCII, multi-byte characters at the boundary); integration test of a
  stored booking.
- **QR-03 Cancelled bookings are kept (legacy).** Cancelling marks the booking with the time it was cancelled; no
  booking is ever deleted by the application. Observed: `cancel.php:12@cd6344d`, `README.txt:82`; R-151 item 4 (a new
  booking after a cancel gets a new number, the old one stays "not found"). Test: integration test that a cancelled
  booking is still stored with its cancellation time.
- **QR-04 What is stored with a booking (legacy).** A booking keeps the seminar, the account, the member's name as it
  was when booking, the dietary note, and the times it was made and (if so) cancelled. Observed:
  `signup.php:46-47@cd6344d`, `setup/schema.sql:29-37`. Test: integration test of the stored booking.

## Behaviour under failure

- **QR-05 Database unavailable (legacy).** When the database cannot be reached, a page request shows
  `Database not available. Please try again later.` and nothing else of the page. Observed:
  `includes/common.php:10-13@cd6344d`. Test: integration test with the database stopped.
- **QR-06 Mail failure does not undo a booking (legacy).** If the confirmation mail cannot be handed to the relay, the
  booking stands; nothing is retried. Observed from the code: `signup.php:61,75@cd6344d` (the result of `mail()` is
  ignored, and the page always says "A confirmation has been sent to <email>."). The new application also records the
  failure in its log (QR-08), and its page says "The confirmation could not be sent to <email>." in place of that
  claim (the owner on #197, D-21). Test: integration tests with the mail relay unreachable, silent and refusing the
  mail, and with it taking the mail (legacy's wording).
- **QR-07 Other failures (fix).** Legacy shows no message for any other error (B-19). After the page has begun, it
  answers HTTP 200 with the page cut off where the error happened (R-200). Before any output (the waiting-list insert
  at `signup.php:36-37@cd6344d` runs before the header is included at `:68`), it answers HTTP 500 with an empty body,
  because the legacy environment runs PHP with `display_errors = Off` (`php.ini:2` of `schraj/seminars-legacy-env` at
  `15e3636`; R-301). The new application answers with an error status and a complete page that
  says the request could not be completed. Exact text of a framework error page is not expected to match. Test:
  integration test that forces an unexpected error.

## What is logged and kept

- **QR-08 Operational log only (legacy has none).** Legacy writes no log of its own (`cross-cutting/conventions.md`,
  whole-repository search). The new application writes one line per request and one per error (including a mail that
  could not be sent) to standard output, and **never writes a password, a session identifier, a cancel link token or a
  dietary note** to it. Nothing else is kept beyond the records the pages create, except the session of each browser
  (until it ends, QR-11) and the count of failed sign-ins per client address and account address (until its window
  ends, QR-14). Test: integration test that signs in,
  books and cancels and searches the captured log for those values.

## Concurrency

- **QR-09 One active place per person, even at the same moment (fix).** At most one active booking exists per member
  per seminar, whatever the timing of their requests. Legacy checks and then inserts in separate statements; two
  sign-ins of one account submitting at once created two bookings and two mails (R-150, B-10). Test: integration test
  that submits the same member's booking concurrently and finds one booking and one mail.
- **QR-10 The capacity rule holds at the same moment (fix of legacy's rule and of its race).** Legacy accepts a booking
  while the active bookings number at most the capacity (so capacity + 1 places can be taken, R-004, B-09). The owner
  decided on #197 (item 7) that a seminar refuses bookings once its capacity is reached (D-23). The new application
  refuses once the active bookings have reached the capacity, atomically: concurrent bookings never take more than the
  capacity. Test: integration test with concurrent bookings by different members for the last places.

## Sessions

- **QR-11 How long a sign-in lasts (legacy, inferred).** A sign-in lasts while the browser is open and the member is
  active; it ends after 24 minutes without a request, and when the browser is closed (session cookie without an expiry).
  Legacy runs on PHP's defaults (1 440 s idle, cookie until the browser closes; `cross-cutting/auth-model.md`,
  S-01.03.04, Q-06); legacy's clean-up is probabilistic, the new application's is exact. Test: integration test with the
  idle limit passed (clock moved), new-only.

## Accessibility, as legacy has it

- **QR-12 Labels, headings and titles (legacy).** Every form field has a visible text label tied to it; the list is a
  table with column headings; every page has a title of the form `<page> - <site name>` and one main heading; no meaning
  is carried by colour alone ("Full", the error and confirmation messages are words). Observed: `login.php:50-51`,
  `signup.php:85`, `index.php:21`, `includes/header.php:5`, `style.css:12-15@cd6344d`; S-04.03.06, S-04.03.07. Test: the
  parity specs find every field by its label and every column by its heading on both applications; an E2E test checks
  the page titles and one main heading per page.
- **QR-13 Text encoding (legacy).** Pages and the confirmation mail are UTF-8; the mail is plain text with
  `charset=utf-8`. Observed: R-001 item 7, `signup.php:60@cd6344d`. Test: integration test of the mail's content type
  with a non-ASCII seminar title.

## Security and operation: the operator's floor

These apply to what is built whatever legacy does. Where a user can observe one, it is an `approved-change` in
`docs/differences.md`. Account creation, password reset and password change do not exist in legacy and are not built,
so the floor's limit applies to sign-in only.

- **QR-14 Repeated sign-in attempts are limited (floor).** Besides legacy's per-account lock (S-01.01.04, kept as
  legacy has it except that its count starts again when a lock ends, D-22), failed sign-in attempts from one client
  address with one email address are limited, whether or not the email exists, so that no email address can be
  tried without limit from one client address (legacy: R-002 item 6). The key is the client address and the email together (DR-16,
  the owner on #197), so one person's failures do not close sign-in for others behind the same address. Test:
  integration test that exceeds the limit from one address and is refused, while another address is not, and another
  account from the same address is not.
- **QR-15 Mail over an encrypted, authenticated connection (floor).** The application sends mail with TLS whenever the
  relay offers it (and refuses to send in clear when TLS is configured as required) and authenticates when credentials
  are configured. Legacy hands mail to a local `sendmail` (`signup.php:61`). Test: integration test against a test SMTP
  server that offers STARTTLS: the connection is upgraded and authenticated.
- **QR-16 Test-only routes are off unless switched on (floor).** Routes that exist only for tests answer "not found"
  unless an explicit setting enables them; no default in the repository enables them. The new application has none
  at all (DR-14). Test: integration test that every `/__test/` address answers as an unknown address, with the old
  setting present and absent (`test/integration/test-routes.test.ts`).
- **QR-17 Links never come from the request's Host header (floor).** The cancel link in the mail, and any absolute link
  the application builds, uses the configured site address only. Test: integration test that books with a forged
  `Host` header and finds the configured address in the mail.
- **QR-18 No unsafe default (floor).** The application refuses to start without the secrets it needs (session secret,
  database address); the repository holds no production secret; development defaults apply only to local runs. Test:
  integration test that starting without the session secret fails.
- **QR-19 Reference data creates no accounts (floor).** The script that creates the required reference data (the site
  settings) creates no accounts, seminars or bookings; sample people exist only in the separate test-data script. Legacy
  has only one script, which loads sample people (`setup/reset.php`, Q-14). Test: integration test that runs the
  reference-data script on an empty database and counts no accounts.
- **QR-20 Security headers (floor).** Every response carries a content security policy, forbids framing, and forbids
  content-type sniffing. Legacy sends none of them (R-001 item 1, B-20). Test: integration test over every route; one E2E
  check on a page.
- **QR-21 Health (floor).** A health endpoint reports unhealthy when the database or the mail relay cannot be reached,
  and healthy otherwise. Legacy has none. Test: integration tests with each dependency stopped.
- **QR-22 Passwords are not stored recoverably (fix).** Passwords are stored only as a salted, slow hash; legacy stores
  and compares them in plain text (`login.php:21`, `setup/reset.php:51-53@cd6344d`, B-03). Not observable from the
  pages. Test: unit test of hashing and verification; integration test that no stored value equals the password.
- **QR-23 Stylesheets and images load (floor, appearance).** No request for a stylesheet or image on any page fails.
  Test: an E2E test that visits every page and fails on any failed stylesheet or image request.
- **QR-24 Another site cannot act for a signed-in member (fix).** A page on another site cannot make a member's
  browser book a place, cancel a booking or sign in. (Signing out from another site stays possible, as in legacy: it
  loses, corrupts or exposes nothing, so the defects rule keeps it; S-01.02.01.) Legacy has no protection: no token on any form,
  sign-out by a plain link, a session cookie without `SameSite` (B-06, B-16; `cross-cutting/auth-model.md`). Booking
  for someone without their knowledge creates a record and a mail they did not ask for; cancelling for them loses their
  place; signing them in to another person's account makes what they then book, and their dietary note, visible to
  that person. Test: integration tests that
  send each of these requests as another site would (no same-site cookie, a foreign `Origin`) and are refused.
