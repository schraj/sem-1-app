# DR-01: How the cancel link identifies and protects a booking

Status: approved by the operator on PR #141 (review of 2026-12-07T06:44:03Z).

Chosen alternative: b.

## Decision

Each booking gets a random, unguessable cancel token: 32 random bytes, which is 43 characters in the link. Only its SHA-256 hash is stored. The mailed link carries the token where legacy's carried the booking number, and anyone who holds the link can view and cancel that one booking without signing in, as in legacy.

## Summary

- **Chosen:** a 32-byte random token per booking (43 characters in the link), drawn when the booking is stored; only its SHA-256 hash is kept. The link is the configured site address followed by `/cancel?token=…` (DR-11).
- **Costs:** one column and about 15 lines. A booking number or a guessed value now gives "could not be found" (a `legacy-bug` difference, B-08). A member whose mail was lost has no link, as in legacy (B-11). Sample bookings were never mailed, so specs that cancel first book through the pages.
- **Rejected:** (a) as legacy keeps B-08, which loses and exposes data; (c) a signed link puts every link behind one shared secret; (d) sign-in and ownership add a sign-in step to every cancel and stop members who cannot sign in from cancelling.
- **Revisit if** the owner answers Q-13 "require sign-in", or wants confirmations re-sent (a new token would be issued).

## Read first in the briefing

§1 "Things in the system" (booking, cancel link); §2 Walkthrough A, the steps that open the mail and cancel; §3 Glossary: "cancel link".

## Appendix A: the alternatives

Each alternative was written by a separate subagent that saw none of the others. They are reproduced as written; where the record's decision differs from the alternative's text, the decision and Appendix C govern.

### DR-01 alternative a: As legacy, the plain sequential booking number in the link

#### What it is
- The booking table in PostgreSQL keeps a sequential integer primary key (`id`, an identity column). Nothing else
  identifies a booking; no token column, no secret, no expiry.
- The confirmation mail (built on the server, sent through the mail library the design picks) carries
  `<SITE_URL>/cancel.php?id=<booking id>` (or the new route's equivalent path with `?id=`). `SITE_URL` comes from
  configuration, never from the request's Host header (QR-17). Whether the legacy double slash (B-15) is kept is a
  separate wording/link question, not part of this decision.
- The cancel page is public. A GET with `id` looks up an active (not cancelled) booking by number and shows
  "Cancel the place for <name> at <title> on <long date> at <start time>?" with "Yes, cancel my place"; a POST with
  the same `id` sets `cancelled_at = now()` in one conditional `UPDATE ... WHERE id = $1 AND cancelled_at IS NULL`.
  Unknown, cancelled, zero, negative, non-numeric or missing ids give "This booking could not be found, or it has
  already been cancelled." No sign-in, no ownership check, no time limit.
- No extra library, table, column or job is needed. The React page calls one GET and one POST endpoint on the Node
  server; both take the number as their only input.

#### How it meets the requirements
- Serves exactly, with no listed difference: S-03.02.03 (the booking number is the only thing the link needs),
  S-03.03.01, S-03.03.02, S-03.03.03, S-03.03.04, S-03.03.05 (re-booking gets a new number and link; the old link says
  "not found"), S-03.03.06 (number read from the address or the form; leading-digit and cookie-precedence quirks can be
  copied or listed), S-04.01.06 (link from configured site address), QR-03 (cancel marks, never deletes).
- Parity specs can read the number from the mail and from a predictable sequence; the same spec runs on both sides
  with no driver difference in what a link looks like.
- **Strains, and in my reading breaks, the defects rule.** B-08 (high) is a defect that both exposes data (any
  visitor reads name, seminar, date and time of every booking by counting) and loses data (any visitor cancels any
  booking, freeing the place for someone else). The fixed constraints say such a defect is fixed. Choosing this
  alternative therefore needs the owner's explicit answer to Q-13 accepting the risk, and B-08 would stay open as a
  kept legacy bug in `docs/owner-decisions.md`; without that answer it is not a permitted choice.
- QR-08 is trivially met (there is no token to keep out of the log; the number itself is not secret).
- QR-24 (cross-site requests) still applies to the cancel POST: the conventional origin/SameSite check covers it,
  but it protects little, since an attacker can cancel directly without a victim's browser.
- QR-14's attempt limiting covers sign-in only; enumerating cancel numbers is not limited unless a rate limit is
  added to the cancel route too (not asked for by any story under this alternative).
- Q-16: nothing shows who cancelled a booking; the cancellation time is all that is kept.

#### Costs
- Build: lowest of any option. One query each for show and cancel; no token generation, storage or comparison.
- Run: nothing beyond the booking table.
- Test: no new unit tests beyond lookup/cancel; parity specs are identical on both sides; no extra CI time.
- Learn: a newcomer reads it in minutes. The cost is a trap: a newcomer must be told (AGENTS.md, differences) that the
  open cancel link is deliberate, or they will "fix" it in a drive-by change.

#### Risks, and what would show each one early
- Mass cancellation or harvesting of who-attends-what by a script walking ids 1..N. Early sign: the operational log
  (QR-08) showing many cancel-page requests from one address, or sequential ids hit in order; a single probe in the
  adversarial review at stage 11 will show it at once and rate it critical/high.
- Reviewers and the operator reject the choice as contrary to the defects rule. Early sign: the design attack and
  the Q-13 answer; if Q-13 is answered "token" or "sign-in", this alternative is dead before any code is written.
- Personal-data exposure (names linked to seminars, e.g. a dietary-or-health-related seminar) becomes a compliance
  question for the owner. Early sign: any owner comment on Q-16 or on data protection.

#### Cost of reversing it later
- Moderate, mostly in the data already sent. Code change: add a token column (or a sign-in plus ownership check),
  generate it at booking time, put it in the mail link, look up by it. A migration back-fills tokens for existing
  bookings, but every confirmation mail already delivered carries a number-only link: either those links keep
  working (the hole stays open for old bookings until their seminars pass) or they stop working (members must be told
  to sign in or contact someone). Parity specs, the driver's link-reading function and the differences list all change.
  No schema is lost; nothing else in the application depends on the link format.

### DR-01 alternative b: random per-booking token, only its hash stored

#### What it is
- When a booking is created, the server draws 32 random bytes with Node's built-in `crypto.randomBytes` (256 bits,
  above the 128-bit minimum) and encodes them `base64url` (43 characters). No extra library.
- Only `SHA-256(token)` is stored, in PostgreSQL, as `bookings.cancel_token_hash bytea NOT NULL UNIQUE`, written in the
  same transaction that inserts the booking (and so covered by the QR-09/QR-10 atomic insert). A plain unsalted hash is
  enough because the token is high-entropy; a slow hash (bcrypt/argon2) is not needed and would slow lookup.
- The token exists in clear only in memory long enough to render the confirmation mail. The link is the configured
  site address + `/cancel.php?id=<token>` (keeps legacy's path and parameter name; only the value changes from a
  sequential number to the token). Built from configuration only, never the Host header (QR-17, S-04.01.06).
- `GET /cancel.php?id=<token>`: hash the parameter, look up an active booking by hash, show the legacy confirm text
  (S-03.03.01) with a form that carries the token in a hidden field. `POST` with the token: one statement
  `UPDATE bookings SET cancelled_at = now() WHERE cancel_token_hash = $1 AND cancelled_at IS NULL RETURNING …`;
  zero rows -> the legacy "could not be found, or it has already been cancelled" text (S-03.03.03). Anything that is
  not a well-formed token (a number, empty, missing, a cookie) gets that same message; the hash is compared through
  the unique index, so there is no timing oracle worth mentioning.
- The cancel page sends `Referrer-Policy: no-referrer` and `Cache-Control: no-store`, so the token does not leak to
  other sites or caches; the request logger redacts the `id` parameter on that path (QR-08).
- The cancel POST is protected like the other forms (QR-24): same-origin check on `Origin`/`Sec-Fetch-Site`; no session
  needed because the token itself is the credential.

#### How it meets the requirements
- **B-08 / Q-13** fixed while keeping the answer "unguessable token, no sign-in", the option closest to legacy: a
  stranger can no longer enumerate names or cancel others' places. Q-13 stays a `req:question`; this is the assumption.
- **S-03.02.03, S-03.03.01–05** keep wording, steps and outcomes: no sign-in, any time (S-03.03.04, Q-11 kept), one
  message for unknown/cancelled, reload after cancel shows "not found", re-booking gives a new token and link, the old
  link stays "not found" (S-03.03.05), booking kept with its time (QR-03).
- **S-03.03.06** (number read leading-digits, cookie `id` precedence) is no longer meaningful and is dropped; every
  such input is just "not found". **B-15** double slash: unaffected; kept or fixed by its own decision.
- **QR-08** (token never logged), **QR-17**, **QR-24** directly served. **QR-03/04** unchanged.
- Differences to list: `legacy-bug` for B-08 (legacy pin: a numbered link opens another person's booking; new: a
  number or a guessed value shows "not found"), and the visibly different link value in the mail.
- Strain: **B-11 mail failure (QR-06)**: if the mail cannot be sent, the token is gone (only the hash is kept) and the
  member has no way to cancel; a resend would need a new token (rotate the hash), which is new behaviour not asked for.

#### Costs
- Build: small, about one column, one helper (generate/hash, ~15 lines), two handlers. No dependency.
- Run: one indexed lookup per cancel request; negligible.
- Test: unit tests of generate/hash/format; integration tests (lookup, double cancel, malformed values, token absent
  from logs, Referrer-Policy). Parity: the driver opens the link exactly as found in the mail on both applications, so
  the same specs run unchanged; the B-08 pair adds one legacy pin and one new spec. No extra CI time of note.
- Learn: one well-known pattern (same as password-reset tokens); a newcomer must understand why the clear token is
  never stored and cannot be shown again.

#### Risks and early signs
- Token leaks via logs, referrer, analytics or mail-catcher retention -> the QR-08 log test and a header test fail.
- A spec or driver tries to compute a link from a booking number -> the spec lint (no test-route reads) catches it;
  the specs fail on the new application at once.
- Support cannot find a booking from a link (hash only) -> shows up as a question from the operator; mitigated by the
  booking number remaining the primary key for database administration.
- Lost mail leaves a booking uncancellable by its owner (above) -> visible in the QR-06 integration test; a later
  "resend" feature would be a new approved change.
- If the owner answers Q-13 "require sign-in", the token becomes redundant (see reversal).

#### Cost of reversing it later
- Low. Switching to sign-in + ownership: drop the column, change the two handlers to check the session account, change
  the link to carry the booking number; already-mailed token links stop working (acceptable only with a notice).
- Switching to a signed (HMAC) link instead: the stored hash goes, links are re-derivable; old token links break.
- Either way: one migration, the cancel handlers, the mail template, the B-08 spec pair and the differences entry.

### DR-01 alternative c: A link signed with a server secret (HMAC over the booking number); nothing extra stored

#### What it is
- The cancel link keeps legacy's shape and adds a signature: `<site_url>/cancel.php?id=<booking number>&sig=<signature>`
  (or the same pair at a new path, if the design renames routes). The booking number stays the sequential primary key.
- `sig` = HMAC-SHA256(key = `CANCEL_LINK_SECRET`, message = `"cancel:" + booking number + ":" + booking created_at`
  in ISO form), truncated to 128 bits, base64url (22 characters). Computed with Node's built-in `node:crypto`
  (`createHmac`, and `timingSafeEqual` for the comparison): no third-party library, no hand-written crypto.
  Including `created_at` (already stored, S-04.02.07) means a link cannot be revived for a different booking that later
  gets the same number (database restored or re-seeded, sequence reset); nothing new is stored.
- The secret is an environment variable on the Node server, separate from the session secret; the server refuses to
  start without it (QR-18). Development and CI use a non-secret value set only in the local/CI configuration.
- Server, on GET and on the confirming POST: parse `id` as legacy does (S-03.03.06), load the booking, recompute the
  signature, compare in constant time. Wrong, missing or malformed `sig`, unknown number, cancelled booking: one and the
  same answer, "This booking could not be found, or it has already been cancelled." (S-03.03.03), so a stranger cannot
  tell a real number from a fake one. The confirm form carries `id` and `sig` as hidden fields.
- One small module (`cancelLink.sign(booking)`, `cancelLink.verify(id, sig)`) used by the mail builder and the cancel
  route; nothing else knows the format.
- The cancel page sends `Referrer-Policy: no-referrer`; the request logger strips the `sig` value (QR-08).

#### How it meets the requirements
- Fixes B-08 and answers Q-13 with "unguessable link, no sign-in" (the option closest to legacy): S-03.03.01,
  S-03.03.02, S-03.03.04 keep working from the mail without signing in; editing the number in the link no longer
  shows or cancels another person's booking (B3 of the briefing now ends on "not found").
- S-03.02.03 / S-04.01.06 / QR-17: link built from the configured site address only; one link per booking, a re-booking
  gets a new number and so a new signature (S-03.03.05). B-15's double slash: kept or dropped per the defects rule; the
  signature does not depend on it.
- S-03.03.03: the "not found" message covers bad signatures too, so no new wording is needed. Opening still changes
  nothing (S-03.03.01).
- QR-24: the confirming POST cannot be forged by another site without the signature, which only the mail holds; the
  general cross-site protection still applies on top.
- QR-08: the signature counts as a "cancel link token" and must not be logged. QR-03: cancelling still only stamps the
  time.
- Strains S-03.03.06 slightly: the "cookie named id takes precedence" quirk can only reach a booking whose signature is
  also supplied; keep the reading order in code but it no longer exposes anything.
- Difference to list: the link's form changes (`legacy-bug` for B-08, with a legacy pin that a changed number shows
  another booking, and a new-side spec that it shows "not found").

#### Costs
- Build: about 30 lines plus unit tests (sign/verify, tampered number, tampered signature, wrong length, other secret,
  same number with different `created_at`). No migration, no column, no index.
- Run: one HMAC per mail and per cancel request; negligible. One more secret to provision and keep.
- Test: parity drivers already read the link from the mail catcher and follow it, so specs are unchanged; one new
  spec per side for "changed number" (B-08). No extra CI time worth counting.
- Learn: HMAC-signed links are a common, documented pattern; a newcomer reads one module. The one subtlety to explain
  is why `created_at` is in the message and why the secret must never change casually.

#### Risks, and what would show each early
- **Secret leaks** (env file committed, logged): anyone can forge a link for every booking, past and future. Shown by
  a secret scan in CI and QR-08's log test; recovery is rotating the secret.
- **Rotating the secret invalidates every outstanding link** at once; members holding a mail can no longer cancel.
  Shown at the first rotation; mitigation if needed is accepting a previous key during a transition (a list of keys,
  still nothing stored per booking).
- **No per-link revocation**: a link cannot be withdrawn without cancelling the booking or rotating the secret. Today
  nothing needs it; a request to "resend a new link" or "invalidate a forwarded mail" would show it.
- **The booking number stays visible** in the link, revealing roughly how many bookings exist. Not personal data; shown
  if the owner treats volumes as confidential.
- **Timestamp precision**: `created_at` must round-trip identically between write and read (PostgreSQL microseconds vs
  JS milliseconds). Shown immediately by the unit/integration test that signs on insert and verifies after reload; fix
  by truncating to milliseconds on insert or signing the stored text form.
- **Signature in Referer or browser history**: mitigated by `no-referrer`; the mail itself is the main exposure, as for
  any link-based scheme.

#### Cost of reversing it later
- Low in code: replace one module and the two places that call it. If moved to a stored random token, add a column
  and a migration; if moved to sign-in plus ownership, change the cancel route and its specs.
- The real cost is links already in members' mailboxes: any change of scheme breaks them unless the old verifier is
  kept for a while (possible, since it needs only the secret and stored data).

### DR-01 alternative d: The link requires signing in, and only the booking's owner may cancel

#### What it is
- The mail keeps legacy's link form: the configured site address + `/cancel.php?id=<booking number>` (double slash kept, B-15; never from `Host`, QR-17). No token, no new column: the booking row already records the account that made it (`account_id`).
- `GET /cancel.php` and `POST /cancel.php` are served by the Node server through the **same sign-in guard as the booking form** (one middleware, one "send to sign-in and come back" mechanism; S-01.03.02). Not signed in: redirect to sign-in with the cancel address as the destination (destination checked to be inside the application, B-01); after sign-in the member lands on the cancel page of that booking.
- Signed in: the server loads the booking `WHERE id = $1 AND account_id = $session.account AND cancelled_at IS NULL`. No row (unknown, cancelled, or **someone else's**) gives the existing message "This booking could not be found, or it has already been cancelled." and no button, so a stranger learns nothing, not even that the number exists (S-03.03.03 wording reused).
- The confirm (POST) repeats the same owner check inside the `UPDATE ... SET cancelled_at = now() WHERE id AND account_id AND cancelled_at IS NULL` (one statement; zero rows changed gives the not-found message), and carries the same anti-forgery protection as every other form (QR-24).
- Libraries: none beyond what sign-in already uses (the chosen session library, the PostgreSQL client). Wording, page title "Cancel", heading, button and "Back to the list" unchanged.

#### How it meets the requirements
- **B-08 fixed** completely: no booking can be seen or cancelled by anyone but its owner; numbers stay sequential but are worthless to a stranger. Answers **Q-13** with its second option.
- **QR-08**: no token exists, so none can leak into logs; **QR-17** unchanged; **QR-24**: the cancel POST is a signed-in action and is protected like booking.
- **S-03.03.02, S-03.03.03, S-03.03.04, S-03.03.05, S-03.02.03** kept as written (link format and "number is all it needs" become "number plus the owner's sign-in").
- **Strains, each a `legacy-bug` difference (B-08) with a legacy pin spec beside the new one:**
  - S-03.03.01 "signed in or not" and S-01.03.02 "only the booking form requires sign-in": a member not signed in now sees the sign-in page first (walkthrough step A10 gains a step; Visitor role loses cancelling, domain briefing table).
  - B3 (someone else's number) now shows the not-found message.
  - S-03.03.06 (cookie `id` precedence, form over address): reading rules kept, but harmless now; a cookie cannot point a member at another's booking.
- **Q-11, Q-12** unaffected. **Q-01** interacts: an inactive account can sign in today, so it can cancel; if Q-01 is answered "refuse inactive", such members can no longer cancel their places (record as a dependency).
- **S-01.01.04** (5 failures lock 15 minutes) now also blocks cancelling for that time.

#### Costs
- **Build:** smallest of any protection: one guard reused, one extra condition in two queries. No migration, no token generation, no secret.
- **Run:** nothing extra.
- **Test:** shared parity specs for the cancel stories sign in first on both applications (legacy's cancel page works when signed in too), so they run unchanged on both. Two `legacy-bug` pairs (not signed in; someone else's booking), four exception entries. Integration tests: owner check on GET and POST, signed-out redirect and return, forged cross-site POST refused. CI time: two or three extra specs, seconds.
- **Learn:** nothing new for a newcomer; "cancel is a signed-in action like booking" is one rule.

#### Risks and early signals
- **Members find it harder:** sessions end on browser close or after ~24 idle minutes (S-01.03.04), so most clicks from the mail meet a sign-in page; a member who forgot the password cannot cancel at all (no reset exists: "email staffdev"), so places are held that would have been freed. Signal: the walkthrough on the new application (14.3) and the operator's reading at the design gate; in use, a fall in cancellations.
- **Cancelling for someone else** (an assistant, a manager, a forwarded mail) stops working; legacy allowed it. Signal: the business answer to Q-13; the "what it cannot tell him" list.
- **Return after sign-in loses the booking** if the destination is not carried exactly (legacy already loses it on POST, S-01.03.03). Signal: a spec that opens the link signed out, signs in and expects the cancel question.
- **Booking whose account is removed** by an administrator can never be cancelled from a page. Signal: S-04 administration stories; integration test.
- **Lock-out** (S-01.01.04, QR-14) blocks a cancel for 15 minutes. Signal: integration test that a locked member is refused.

#### Cost of reversing it later
Low to moderate. Moving to an unguessable token later means a migration adding a token column (existing bookings get one), changing the mail body, and dropping the guard from the cancel route; mails already sent carry plain numbers, so the sign-in-and-owner path would have to remain for those links or they stop working. The parity specs and `legacy-bug` entries for the cancel stories would be rewritten. No data is lost either way.

## Appendix B: the attack

Written by a subagent that wrote none of the alternatives; it names the requirements it tested each against.

### Attack on DR-01 (how the cancel link identifies and protects a booking)

Read: brief.md, alts DR-01-a..d, `requirements/requirements.md` (S-01.03.02/03/04, S-03.02.01..05, S-03.03.01..06,
S-04.01.06, S-04.02.07, Q-01, Q-06, Q-11, Q-12, Q-13, Q-16, B-01, B-08, B-11, B-15), `docs/quality-requirements.md`
(QR-03, QR-06, QR-07, QR-08, QR-11, QR-14, QR-16, QR-17, QR-18, QR-24). Legacy source not opened.

#### Cross-cutting point that applies to b and c (and not to a, d)
**Parity setup for bookings that the spec cannot book itself.** S-03.03.04 (cancel after closing, on the day, after the
seminar) needs a booking on a closed or past seminar. Legacy's pages cannot book one or move a seminar's date, so the
legacy side can only use a seeded booking and open `cancel.php?id=<seeded number>`. Under b and c the new side has no
link for a seeded booking: no mail was ever sent for it, b keeps only a hash, c's signature needs the server secret.
A test-only route returning the link is "reading from a test API what a user gets from a mail" (forbidden for
drivers). The way out (book an open seminar through the UI, then move its dates through a test-only route, then follow
the mail link) is legitimate setup but differs in kind from the legacy side and makes the driver's setup function
asymmetric. Neither alternative counts this work. **serious** for b and c (tested against S-03.03.04, QR-16).

#### a: plain sequential number, as legacy
- **Defects rule / B-08 / Q-13: fatal.** B-08 is rated high and both exposes (name, seminar, date of every booking by
  counting) and loses data (anyone frees anyone's place). The fixed constraint says such a defect is fixed. Q-13 as
  published already states "B-08 ... is fixed" and offers only token or sign-in; "keep" is not among its options, so
  the alternative's escape ("needs the owner's explicit answer to Q-13 accepting the risk") reopens a settled rule,
  not an open question. The alternative concedes this itself.
- **QR-24: minor, but hollow.** An origin check on the cancel POST meets the letter, yet the attacker needs no victim
  browser; the QR's intent (no one acts for a member) is not met for cancelling.
- **QR-14 / S-03.03.03: serious.** Enumeration of ids 1..N is unlimited; nothing in the floor limits it, and adding a
  limit on the cancel route is new behaviour no story asks for (Economy) yet is the only mitigation offered.
- **Q-16:** nothing shows who cancelled; with an open link this becomes a data-protection question, not just audit.
- Claims check: "lowest build cost" is true; "parity specs identical" is true. The "trap for newcomers" cost is real
  and understated: AGENTS.md would have to defend a known high-severity hole.

#### b: random token, only SHA-256 stored
- **S-03.03.04 parity setup:** see cross-cutting; **serious**. Seeded/test-data bookings on the new side can never be
  cancelled from a page at all (their clear token never existed), so a walkthrough or newcomer cannot try the cancel
  page on sample data without booking first.
- **S-03.03.06: serious (uncounted differences).** "Dropped" is not an option under the rules: each acceptance criterion
  ('1abc' is booking 1; number from form or address alone; cookie `id` precedence) is observable legacy behaviour and
  needs a listed difference (legacy-bug, as part of B-08) with a legacy pin and a new-side spec, i.e. up to three more
  exception pairs. The alternative lists only one B-08 pair.
- **QR-08: serious.** In a React front end with a Node API the token travels on at least two paths: the page address
  (`/cancel.php?id=…`, served as the SPA shell) and the API call(s) for show and confirm (query or body). "The request
  logger redacts `id` on that path" names one path; every path and any error log line that echoes the request (QR-07
  error handling) must redact it too. Not fatal, but the alternative's "~15 lines" undercounts.
- **B-11 / S-03.02.04 / QR-06: minor, mis-stated.** "If mail fails the member has no way to cancel" is presented as a
  strain of this alternative; legacy has exactly that outcome (S-03.02.04: "they have no cancel link"), so parity is
  not harmed. The real cost is forward: any later fix of B-11 (resend) needs token rotation, i.e. new behaviour.
- **S-03.02.03 / S-04.01.06:** AC "the booking number ... is the only thing the link needs" becomes untrue; needs its
  own differences line (the alternative mentions "the visibly different link value", fine).
- Claims check: 32 bytes base64url = 43 chars, correct; unsalted SHA-256 for a 256-bit random token is the standard
  practice, correct; lookup by hash through the unique index has no useful timing signal, correct. `Cache-Control:
  no-store` on an SPA page also needs to cover the API responses carrying name and seminar; not stated.

#### c: HMAC over booking number + created_at, nothing stored
- **S-03.03.04 parity setup:** see cross-cutting; **serious**.
- **QR-18 / secrets: serious.** One secret protects every booking past and future; its leak (or the dev/CI value being
  used in a real run, since the repository is public and "a non-secret value set only in local/CI configuration" sits in
  the repo) silently re-opens B-08 in full. QR-18 demands that development defaults apply only to local runs; the
  alternative must make the server refuse the known dev value outside local mode, which it does not say. Rotation
  breaks every outstanding link at once (acknowledged).
- **S-04.02.07 / Q-15: minor.** Administration is done directly in the database; an administrator editing or
  re-importing `created_at` invalidates that booking's link with no visible reason. The microsecond/millisecond
  round-trip (acknowledged) is a real trap: pg returns `timestamptz` as a JS `Date` (milliseconds), so signing on insert
  with a JS time and verifying after reload of a microsecond value fails unless the column precision is fixed.
- **S-03.03.03 / QR-07: minor.** `crypto.timingSafeEqual` throws `RangeError` when the buffers differ in length; a short
  or overlong `sig` gives a 500 error page instead of "could not be found" unless the length is checked first (the
  alternative's unit list mentions "wrong length", so it is half-counted).
- **S-03.03.06: minor.** Keeping legacy's id reading (leading digits, cookie precedence) is possible and now harmless;
  but the signature source must not follow the same cookie precedence, or a cookie `sig` becomes a second channel.
- **S-03.02.03:** the link visibly changes (adds `&sig=`); differences line needed; the booking count is exposed
  (acknowledged, minor).
- Claims check: 128-bit truncated HMAC-SHA256 is acceptable; base64url of 16 bytes = 22 chars, correct; "nothing new is
  stored" is true but one secret is added to every environment and the README (newcomer cost understated).

#### d: sign-in required, owner only
- **First priority / S-01.03.02 / S-03.03.01: serious, bordering fatal.** The defects rule allows fixing B-08, but this
  fix changes the steps for every legitimate cancel: S-01.03.02 ("the cancel page does not require sign-in") and
  S-03.03.01 ("signed in or not") both become untrue for the owner, not only for strangers. With QR-11/Q-06 (sign-in
  ends on browser close or 24 idle minutes), nearly every click from the mail meets the sign-in page. Q-13 lists this
  option, so it is allowed, but it is the larger departure from "steps stay as legacy".
- **Blocks a task (defects rule turned around): serious.** A member who forgot the password (no reset exists), a member
  locked by S-01.01.04 or by QR-14's per-address limit (which another person can trigger, Q-04), and a booking whose
  account was removed in the database (S-04.02.07, Q-15) cannot cancel; the place stays held. Q-01 answered "refuse
  inactive" would add inactive members. The new application thus creates a "blocks the user from finishing a task"
  defect of its own. Acknowledged as risks, not as requirement failures.
- **S-01.03.02 return-after-sign-in, B-01: serious.** The cancel address must survive the sign-in round trip with its
  `id`, through the B-01 fix (destination inside the application). A confirm POST after expiry loses the booking
  exactly as S-01.03.03 does for booking; the alternative notes this but counts no spec for it.
- **Parity cost: understated.** S-03.03.01, S-03.03.02, S-01.03.02 each need a legacy-bug pair (signed-out view; someone
  else's number; signed-out confirm); the alternative counts two pairs/four entries.
- **QR-24:** met as for booking. **QR-08:** no token, met. **S-03.03.06:** kept, harmless; correct.
- Claims check: "no new column, booking already records account_id" holds per QR-04/S-04.02.07; "smallest build" true.

#### Worst finding per alternative
- a: fatal: keeps B-08, a high data-exposing and data-losing defect the defects rule requires fixed; Q-13 offers no "keep".
- b: serious: S-03.03.04 cannot be set up symmetrically for parity (no link for seeded or past bookings), plus uncounted S-03.03.06 difference pairs.
- c: serious: one shared secret guards every link, with a public-repo dev value and no stated refusal of it outside local runs (QR-18), plus the same S-03.03.04 parity-setup gap as b.
- d: serious (near fatal): every owner's cancel gains a sign-in step and some owners (forgotten password, locked, removed account) can no longer cancel at all.

## Appendix C: how the attack's findings on the chosen alternative are handled

- **Parity setup for S-03.03.04: adopted.** A cancel after closing needs a mailed link. On the new application a spec books
  an open seminar through the pages, reads the link in the mail catcher, and then moves that test seminar's date
  through a test-only route (DR-12). On legacy, the same spec uses a seeded booking as #134 assumes. That asymmetry is in
  setup only, which the brief allows; the results are read the same way on both sides.
- **S-03.03.06 reading rules (leading digits, cookie `id`): adopted.** The token is read from the same places, in the
  same order, as legacy reads the number (cookie `id`, else the form, else the address; the double slash still works).
  Reading leading digits no longer applies, because the whole value is hashed. That change is part of the B-08
  difference, with a legacy pin for each observable rule: `1abc` opens booking 1, and a number in the address alone
  confirms. On the new application such a value is "not found".
- **QR-08 token on every path: adopted.** There is no JSON API (DR-02), so the token travels only in the page address and
  the hidden form field. The request log line is written by our own serializer, which drops the `id` query parameter on
  every path (A-statement on logging). `Cache-Control: no-store` already applies to every page (S-04.03.04).
- **B-11 strain: noted as stated by the attack.** Legacy has the same outcome; no change.
- **Design attack F16, F22 (reviewer): adopted.** The token is read from the address to open and from the form to confirm. Cookie precedence and leading digits are dropped as part of B-08. The clear token appears only in the mail and in the cancel page.

## Change log

- Created in the design pull request.
- Design review round 1 (operator, PR #141, before approval): the link's address follows DR-11's new addresses (`/cancel?token=`); decision wording adjusted.
- After approval: status line updated to record the operator's approval.
