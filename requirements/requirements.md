---
kind: knowledge
subject: system
applies_to:
  - "**"
source:
  - requirements/requirements.json
  - commit cd6344d
model: claude-opus-5-5
aspect: requirements
true_at: cd6344d
consolidates: []
last_verified: 2026-12-06
---

# Requirements: Staff Development Seminars (legacy PHP)

Code at `cd6344d` · generated 2026-12-07 · 4 epics, 74 stories, 16 questions, 22 suspected bugs, 3 discrepancies

## Roles

| Role | How the system identifies it |
|---|---|
| Visitor | anyone without a signed-in session (no account_id in the session); includes a member of staff who has not signed in, and anyone holding a cancel link |
| Member of staff | a row in accounts, signed in (session account_id); every account, active or not (the flag is never read). Always also a Visitor for public pages; stories use the narrowest role |
| Administrator | a maintainer with access to the server's files and database; there are no administrator pages (README.txt:8-9,51-74,80-81) |
| System | the application acting on its own (sending mail, applying the sign-in lockout) |

## E-01 Signing in and out

Members of staff sign in with email address and password (with a per-account lockout), see on every page that they are signed in, are asked to sign in before booking, and sign out.

### F-01.01 Sign in

Credentials and their normalisation, the single failure message, the destination after sign-in, the failed-login lockout, inactive accounts, signing in while signed in, the help line.

#### S-01.01.01 Sign in with email address and password

**As** Member of staff, **I can** sign in with my email address and password, **so that** I can book places on seminars.

Acceptance criteria:
- When the email address and password match an account, the person is signed in and sent on to their destination (the seminar list when none was given, see S-01.01.03); no success message is shown.
- Spaces before and after the email address are ignored and the address is matched without regard to letter case: " Tom.Okafor@Example.org " signs in as tom.okafor@example.org.
- The password must match as typed: it is not trimmed and letter case matters (numeric-looking passwords are an exception, B-04).
- A successful sign-in clears the account's count of wrong passwords (S-01.01.05) and records the time of the sign-in against the account; that time is not shown anywhere.
- Every account has the same rights once signed in; there are no roles.

Basis: code, system · Confidence: high · Related: B-03, B-04, B-05
Evidence: `login.php:8-14@cd6344d`; `login.php:21@cd6344d`; `login.php:29-36@cd6344d`; `setup/schema.sql:6-17@cd6344d`; `records/R-001-legacy-probe-2026-12-07.md item 4`; `records/R-002-sign-in-probe.md items 3, 9`

#### S-01.01.02 One message for every failed sign-in

**As** Visitor, **I can** be told when my sign-in did not work.

Acceptance criteria:
- When a sign-in fails for any reason (unknown email address, wrong password, locked account, empty fields) the person stays not signed in and sees exactly "Sorry, that email address and password do not match our records."
- After a failure the email address is offered again as entered but trimmed and lower-cased; the password is not kept.
- The outcome does not reveal whether the email address belongs to an account or whether the account is locked: the message and response are the same in every case.
- The destination given for the sign-in (S-01.01.03) is kept, so a later successful attempt still goes there.

Basis: code, system · Confidence: high
Evidence: `login.php:9@cd6344d`; `login.php:38@cd6344d`; `login.php:46-50@cd6344d`; `records/R-001-legacy-probe-2026-12-07.md item 12`; `records/R-002-sign-in-probe.md items 2, 5, 6, 10`

#### S-01.01.03 Go on to the page that asked for sign-in

**As** Visitor, **I can** arrive, after signing in, where I was going.

Acceptance criteria:
- When a person was sent to sign in on the way to a page (S-01.03.02), a successful sign-in takes them to that page, for the same seminar.
- With no destination given, a successful sign-in goes to the seminar list.
- The destination stays with the sign-in form through failed attempts (S-01.01.02), so the first successful attempt still goes there.

Basis: code, system · Confidence: high
Evidence: `login.php:6@cd6344d`; `login.php:35@cd6344d`; `login.php:49@cd6344d`; `includes/common.php:36-41@cd6344d`; `records/R-001-legacy-probe-2026-12-07.md items 3, 14`; `records/R-002-sign-in-probe.md items 7, 8`; `records/R-101-session-lost-on-booking-submit.md items 1, 3`

#### S-01.01.04 An account is locked for 15 minutes after five wrong passwords

**As** System, **I can** lock an account after five wrong passwords, **so that** passwords cannot be guessed by trying many.

Acceptance criteria:
- The fifth wrong password for an existing account (counted since its last successful sign-in) locks the account for 15 minutes from that attempt; four wrong passwords followed by the right one sign in.
- While the account is locked every attempt fails with "Sorry, that email address and password do not match our records.", including one with the right password; nothing says the account is locked or when to try again.
- Attempts made while the account is locked are not counted and do not extend the lock.
- From 15 minutes (900 seconds) after the fifth wrong password, the right password signs in and clears the count.
- The limits (5 attempts, 15 minutes) are set in the server's configuration file; no page shows or changes them.

Basis: both · Confidence: high · Related: Q-03
Evidence: `login.php:17-27@cd6344d`; `config.php:12-13@cd6344d`; `records/R-002-sign-in-probe.md items 5, 11`; `sources/md/legacy-repo/README.txt.md`

#### S-01.01.05 Wrong passwords keep counting until a successful sign-in

**As** System, **I can** keep the count of wrong passwords until the next successful sign-in.

Acceptance criteria:
- Wrong passwords for an account add up with no time limit until the next successful sign-in; they do not expire (from the code; not observed over a long span).
- When a lock ends the count is not cleared: one wrong password after a lock has ended locks the account again for 15 minutes from that attempt.
- Only a successful sign-in clears the count (an administrator can also clear it in the database, part-c); signing out does not change it.

Basis: both · Confidence: high · Related: Q-02, D-01
Evidence: `login.php:18-25@cd6344d`; `login.php:30@cd6344d`; `logout.php:1-6@cd6344d`; `records/R-002-sign-in-probe.md item 12`; `sources/md/legacy-repo/README.txt.md`

#### S-01.01.06 Attempts are limited only per existing account

**As** System, **I can** limit attempts only for email addresses that belong to an account.

Acceptance criteria:
- Attempts with an email address that belongs to no account are never limited: each one, however many, gets "Sorry, that email address and password do not match our records."
- There is no limit by where attempts come from (network address, browser or session).
- Anyone who knows an account's email address can lock it with five wrong passwords, and keep it locked by repeating that every 15 minutes (from the code).

Basis: code, system · Confidence: high · Related: Q-04
Evidence: `login.php:12-27@cd6344d`; `records/R-002-sign-in-probe.md item 6`

#### S-01.01.07 Inactive accounts sign in like active ones

**As** Member of staff, **I can** sign in although my account is marked inactive.

Acceptance criteria:
- An account marked inactive signs in exactly as an active one and is shown as signed in (sample: Ruth Evans).
- Once signed in, an inactive account can open the booking form like any other (booking itself: part-b).
- Nothing in the application reads the inactive mark.

Basis: code, system · Confidence: high · Related: Q-01
Evidence: `login.php:12-22@cd6344d`; `setup/schema.sql:12@cd6344d`; `setup/reset.php:48@cd6344d`; `records/R-002-sign-in-probe.md item 9`

#### S-01.01.08 Signing in while already signed in

**As** Member of staff, **I can** sign in again, possibly as someone else, without signing out first.

Acceptance criteria:
- The sign-in form is offered to a signed-in person as to anyone; the page still shows who is signed in.
- A successful sign-in as another account replaces the current one; there is no need to sign out first.
- A failed attempt while signed in leaves the current sign-in as it was (from the code).
- Every successful sign-in starts a new session; a session identifier chosen beforehand by the browser does not become signed in.

Basis: code, system · Confidence: high
Evidence: `login.php:1-6@cd6344d`; `login.php:29-38@cd6344d`; `records/R-002-sign-in-probe.md item 3`

#### S-01.01.09 Help for a forgotten password

**As** Visitor, **I can** know what to do when I have forgotten my password.

Acceptance criteria:
- The sign-in page says "Forgotten your password? Please email <contact address>.", where the contact address is the site's contact setting (seeded: staffdev@example.org).
- The application has no way to reset or change a password, to create an account, or to stay signed in across browser sessions; accounts are set up by the maintainers (README: "Accounts are set up by us (no self registration yet).").

Basis: both · Confidence: high
Evidence: `login.php:54@cd6344d`; `sources/md/legacy-repo/README.txt.md`; `records/R-002-sign-in-probe.md item 1`

#### S-01.01.10 The sign-in form

**As** Visitor, **I can** sign in by giving my email address and password.

Acceptance criteria:
- Sign-in, headed 'Sign in', asks for an 'Email address' and a 'Password'; the password is hidden as it is typed.
- Nothing is checked before the attempt is sent: an empty field or text that is not an email address is accepted by the form and answered with the one failure message (S-01.01.02).
- Opened afresh, the form is empty; it carries the destination given in the address, or the seminar list when none is given (S-01.01.03).
- Under the form is the forgotten-password help line (S-01.01.09).
- Opening the sign-in page changes nothing; only submitting the form attempts a sign-in.

Basis: code, system · Confidence: high
Evidence: `login.php:8-10@cd6344d`; `login.php:41-54@cd6344d`; `http://localhost:8480/login.php (running legacy, GET signed in as fiona.grant, 2026-12-07T03:49:56Z)`; `records/R-002-sign-in-probe.md items 1, 10`

#### S-01.01.11 The destination after sign-in is not checked

**As** Visitor, **I can** be sent wherever the sign-in's destination says.

Acceptance criteria:
- The destination is followed as given, without any check: an address on another site (https://example.com/x, //evil.example/x) or a javascript: address is used as is (B-01).
- A destination may also come from a cookie named next, which takes precedence over the one in the address or the form (B-01).
- A destination containing a line break leaves the person signed in but on an empty page (B-02).
- An empty destination answers the successful sign-in with a redirect to an empty address, which a browser shows as an empty page at the sign-in address; a destination sent as a list in the submitted form redirects to 'Array' (observed with a crafted submission; a list given in the sign-in page's address is not carried into its form, which then holds an empty destination). The person is signed in either way.

Basis: code, system · Confidence: high · Related: B-01, B-02
Evidence: `login.php:6@cd6344d`; `login.php:35@cd6344d`; `login.php:49@cd6344d`; `records/R-001-legacy-probe-2026-12-07.md item 14`; `records/R-002-sign-in-probe.md items 7, 8`; `records/R-302-empty-and-list-destination.md`

### F-01.02 Sign out

Ending the sign-in from any page.

#### S-01.02.01 Sign out

**As** Member of staff, **I can** sign out, **so that** nobody else using this browser acts as me.

Acceptance criteria:
- A signed-in person can sign out from any page; afterwards they are not signed in and are taken to the seminar list, with no message.
- After signing out the booking form asks for sign-in again; the ended session does not become signed in again if the browser presents it later.
- Signing out when not signed in simply goes to the seminar list.
- Signing out does not change the account's count of wrong passwords.
- Signing out needs no confirmation and is not protected against being triggered from another site (B-06).

Basis: code, system · Confidence: high · Related: B-06
Evidence: `logout.php:1-6@cd6344d`; `includes/header.php:12-13@cd6344d`; `records/R-001-legacy-probe-2026-12-07.md item 13`; `records/R-002-sign-in-probe.md item 4`; `records/R-101-session-lost-on-booking-submit.md item 4`

### F-01.03 Signed-in state shown on every page

The header's user box, which pages need sign-in and the return to the booking page, how long a sign-in lasts.

#### S-01.03.01 Every page shows who is signed in

**As** Member of staff, **I can** see on every page whether and as whom I am signed in.

Acceptance criteria:
- On every page a signed-in person sees "Signed in as <name> | Sign out", where Sign out signs them out (S-01.02.01).
- A person who is not signed in sees "Sign in" instead, which leads to sign-in with the seminar list as destination.
- The name shown is the account's name as it was at sign-in; a later change to the account's name, or its removal, is not shown until the next sign-in (from the code).
- The name is shown as plain text: markup in a name is not interpreted.

Basis: code, system · Confidence: high · Related: Q-05
Evidence: `includes/header.php:11-17@cd6344d`; `login.php:34@cd6344d`; `records/R-002-sign-in-probe.md item 3`; `records/R-101-session-lost-on-booking-submit.md item 4`

#### S-01.03.02 Booking requires sign-in and returns to the seminar

**As** Visitor, **I can** be asked to sign in when I try to book, and come back to the seminar.

Acceptance criteria:
- Only the booking form requires sign-in; the seminar list, the cancel page, sign-in and sign-out do not.
- A person who opens the booking form for a seminar without being signed in is sent to sign in, with no explanation, and once signed in arrives at the booking form for that seminar.
- A booking submitted without a signed-in session is not processed (nothing is booked, no mail is sent); the person is sent to sign in.

Basis: code, system · Confidence: high
Evidence: `includes/common.php:32-41@cd6344d`; `signup.php:1-3@cd6344d`; `records/R-001-legacy-probe-2026-12-07.md item 3`; `records/R-101-session-lost-on-booking-submit.md items 1-2`

#### S-01.03.03 A booking sent after the sign-in has ended loses the seminar

**As** Member of staff, **I can** finish a booking after my sign-in ended while the form was open.

Acceptance criteria:
- When the sign-in has ended while the booking form was open, submitting the form sends the person to sign in; after signing in they arrive at the seminar list, not at the booking form, and must choose the seminar again.
- What was typed in the form (dietary needs) is lost and nothing is booked.

Basis: code, system · Confidence: medium · Related: B-07
Evidence: `includes/common.php:36-41@cd6344d`; `signup.php:1-10@cd6344d`; `records/R-101-session-lost-on-booking-submit.md items 2-3`

#### S-01.03.04 How long a sign-in lasts

**As** Member of staff, **I can** stay signed in while I use the site.

Acceptance criteria:
- The session cookie is set without an expiry (observed), so (inferred) a sign-in ends when the browser is closed.
- (inferred) A sign-in unused for more than about 24 minutes may end at any later request (PHP's default session lifetime of 1440 seconds with occasional clean-up); no warning is given and the person is simply no longer signed in.
- (inferred) There is no fixed maximum length for a sign-in that is in use.

Basis: code, system · Confidence: low · Related: Q-06
Evidence: `includes/common.php:4@cd6344d`; `records/R-001-legacy-probe-2026-12-07.md item 1`; `http://localhost:8480/ (running legacy, GET, Set-Cookie: PHPSESSID=...; path=/, 2026-12-07T03:49:26Z)`

## E-02 Finding a seminar

Anyone can see the coming seminars, with places left, and go to book one.

### F-02.01 List of upcoming seminars

The public list (index.php): which seminars, order, columns, places left / Full, sign-up links.

#### S-02.01.01 See which seminars are coming up

**As** Visitor, **I can** see every seminar dated today or later, without signing in.

Acceptance criteria:
- Every seminar whose date is today or later is listed; a seminar dated before today is not listed.
- 'Today' is the calendar date in the site's timezone (Europe/London in the shipped settings), so a seminar stays listed for the whole of its own day, even after it has started and although booking for it has closed.
- The list is the same whether or not the visitor is signed in, and needs no sign-in.
- There is no paging and no upper limit: all coming seminars are listed at once.
- The list is headed 'Upcoming seminars'.

Basis: code, system · Confidence: high · Related: Q-07
Evidence: `index.php:4-10@cd6344d`; `index.php:17-18@cd6344d`; `includes/common.php:26@cd6344d`; `records/R-001-legacy-probe-2026-12-07.md (running legacy, 2026-12-07T02:39Z)`; `records/R-003-booking-probe.md (running legacy, 2026-12-07T02:41Z)`; `http://localhost:8480/ (running legacy, 2026-12-07T03:31:53Z)`; `http://localhost:8480/ (running legacy, GET, 2026-12-07T03:49:26Z)`

#### S-02.01.02 Order of the list

**As** Visitor, **I can** see the coming seminars in date order.

Acceptance criteria:
- Seminars are ordered by date, earliest first.
- Seminars on the same date are ordered by title, not by start time (observed: 'Copyright for Teaching' at 15:00 is listed before 'Ethics in Fieldwork' at 13:30 on the same day).
- (inferred) Titles compare by byte value (SQLite's default collation): capital letters sort before lower-case ones and accented letters after 'z'.

Basis: code, system · Confidence: medium · Related: Q-08
Evidence: `index.php:9@cd6344d`; `records/R-001-legacy-probe-2026-12-07.md (running legacy, 2026-12-07T02:39Z)`; `records/R-003-booking-probe.md (running legacy, 2026-12-07T02:41Z)`; `http://localhost:8480/ (running legacy, 2026-12-07T03:31:53Z)`

#### S-02.01.03 What the list shows for each seminar

**As** Visitor, **I can** see the date, start time, title and room of each coming seminar.

Acceptance criteria:
- The date is shown as short weekday, day without leading zero, short month and year, in English, e.g. 'Mon 7 Dec 2026'.
- The start time, title and room are shown as recorded for the seminar (e.g. '09:30'), with no reformatting.
- The seminar's description is not shown on the list.
- The list does not say whether the visitor already has a place on a seminar, nor whether booking for it has closed.
- The columns are headed Date, Time, Seminar, Room and Places.

Basis: code, system · Confidence: high
Evidence: `index.php:21@cd6344d`; `index.php:26-29@cd6344d`; `records/R-003-booking-probe.md (running legacy, 2026-12-07T02:41Z)`; `http://localhost:8480/ (running legacy, 2026-12-07T03:31:53Z)`

#### S-02.01.04 Places left or Full

**As** Visitor, **I can** see how many places are left on each coming seminar.

Acceptance criteria:
- Places taken = the seminar's bookings that have not been cancelled; a cancelled booking frees its place at once.
- When places taken is less than the capacity, the list shows '<capacity minus taken> left', e.g. '23 left', and '1 left' for one (no singular wording).
- When places taken equals or exceeds the capacity, the list shows the word 'Full' (never a number, never a negative number).
- 'Full' is said in words; its red bold styling adds no further meaning.
- A seminar shown as 'Full' can still accept one more booking (see the capacity rule).

Basis: code, system · Confidence: high · Related: B-09
Evidence: `index.php:6@cd6344d`; `index.php:23@cd6344d`; `index.php:30@cd6344d`; `style.css:12@cd6344d`; `records/R-003-booking-probe.md (running legacy, 2026-12-07T02:41Z)`; `records/R-004-capacity-probe.md (running legacy, 2026-12-07T03:29Z)`; `records/R-151-booking-cancel-probe.md (running legacy, 2026-12-07T03:32Z)`

#### S-02.01.05 Go from the list to booking a seminar

**As** Visitor, **I can** follow a 'Sign up' link from any listed seminar to that seminar's booking page.

Acceptance criteria:
- Every listed seminar has a 'Sign up' link to its booking page, including seminars shown as 'Full' and seminars for which booking has already closed (today's, and tomorrow's after 17:00).
- Following the link while signed out leads to sign-in first (see S-03.01.01).
- For a closed seminar the link leads to the message 'Sign-up for this seminar has closed.'

Basis: code, system · Confidence: high · Related: Q-07
Evidence: `index.php:31@cd6344d`; `records/R-001-legacy-probe-2026-12-07.md (running legacy, 2026-12-07T02:39Z)`; `records/R-003-booking-probe.md (running legacy, 2026-12-07T02:41Z)`; `http://localhost:8480/ (running legacy, 2026-12-07T03:31:53Z)`

#### S-02.01.06 No seminars coming up

**As** Visitor, **I can** be told when no seminar is planned.

Acceptance criteria:
- When no seminar is dated today or later, the heading 'Upcoming seminars' is followed by 'There are no seminars planned at the moment.' and no list (from the code; not observed: the sample data always has coming seminars).
- Seminars dated before today do not count: a programme with only past seminars shows the same text.

Basis: code · Confidence: medium
Evidence: `index.php:4-10@cd6344d`; `index.php:15-18@cd6344d`

## E-03 Booking a place

A signed-in member of staff books a place on a seminar, gets a confirmation mail with a cancel link, and can cancel from that link.

### F-03.01 Booking form and rules

signup.php: access, the page, closing rule, dietary note, duplicate and capacity checks, waiting-list branch, outcomes, concurrency.

#### S-03.01.01 Booking needs a signed-in member of staff

**As** Visitor, **I can** be sent to sign in when opening a booking page while signed out, and come back to it afterwards.

Acceptance criteria:
- A visitor who is not signed in and opens or submits any booking page is sent to sign in, before anything about the seminar is checked (also for an unknown or non-numeric seminar number).
- After signing in from there, the visitor returns to the booking page they asked for (same address, including the seminar number in the address).
- Any signed-in account may book, including an account marked inactive (the flag is never checked).
- A booking is always for the signed-in account; nothing lets a member book for someone else.

Basis: code, system · Confidence: high
Evidence: `signup.php:3@cd6344d`; `signup.php:11@cd6344d`; `signup.php:47@cd6344d`; `includes/common.php:36-41@cd6344d`; `records/R-001-legacy-probe-2026-12-07.md (running legacy, 2026-12-07T02:39Z)`; `records/R-003-booking-probe.md (running legacy, 2026-12-07T02:41Z)`

#### S-03.01.02 Booking page for an unknown seminar

**As** Member of staff, **I can** be taken back to the list when the booking address names no existing seminar.

Acceptance criteria:
- When the seminar number is missing, 0, not a number, or names no seminar, the member is sent to the seminar list with no message.
- (inferred) The number is read as its leading digits, so '8abc' is treated as seminar 8 (PHP integer cast; observed for the cancel page, same code pattern).
- A seminar that exists but is past is not 'unknown': its page shows that sign-up has closed.
- When the number is sent both in the address and in the submitted form, the submitted form's number is used.
- (inferred) A cookie named id takes precedence over both (PHP request order; observed on the cancel page, S-03.03.06).

Basis: code, system · Confidence: medium
Evidence: `signup.php:5-10@cd6344d`; `includes/common.php:51-56@cd6344d`; `records/R-001-legacy-probe-2026-12-07.md (running legacy, 2026-12-07T02:39Z)`; `records/R-151-booking-cancel-probe.md (running legacy, 2026-12-07T03:32Z)`; `http://localhost:8480/cancel.php?id=1 with cookie id=13 (running legacy, GET, 2026-12-07T03:49:49Z; records/R-300-story-review.md)`

#### S-03.01.03 Seminar details on the booking page

**As** Member of staff, **I can** see the seminar's title, date, time, room and description before booking.

Acceptance criteria:
- The page shows the seminar's title and the line '<long date> at <start time>, <room>', e.g. 'Wednesday 6 January 2027 at 11:00, Library Seminar Room' (full weekday, day without leading zero, full month, year).
- The description is shown with its line breaks kept; when the seminar has no description (or, from the code, a description that is just '0') nothing is shown in its place.
- These details are shown in every state of the page (open, closed, after an error, after booking).
- The page does not show how many places are left, nor whether the member already has a place; both are found out only on submitting.

Basis: code, system · Confidence: high
Evidence: `signup.php:70-72@cd6344d`; `includes/common.php:58-60@cd6344d`; `records/R-001-legacy-probe-2026-12-07.md (running legacy, 2026-12-07T02:39Z)`; `records/R-151-booking-cancel-probe.md (running legacy, 2026-12-07T03:32Z)`

#### S-03.01.04 Booking form

**As** Member of staff, **I can** book a place on an open seminar with an optional dietary note.

Acceptance criteria:
- While the seminar is open, the page shows 'Name: <name>' (not editable), where the name is the account's name as recorded now (which can differ from the name in the header, S-01.03.01), an optional free-text field 'Dietary needs (optional)', and a 'Sign up' button.
- Under the form the page says 'Sign-up closes at 17:00 the day before.' (the hour is the configured closing hour).
- The dietary field always starts empty, also when the form is shown again after a refusal.
- (inferred) The form carries no protection against being submitted from another site while the member is signed in.
- Opening the booking page books nothing; only submitting the form does.

Basis: code, system · Confidence: medium · Related: B-16, B-18
Evidence: `signup.php:80-89@cd6344d`; `config.php:16@cd6344d`; `records/R-001-legacy-probe-2026-12-07.md (running legacy, 2026-12-07T02:39Z)`; `records/R-151-booking-cancel-probe.md (running legacy, 2026-12-07T03:32Z)`; `signup.php:11@cd6344d`; `signup.php:19@cd6344d`; `http://localhost:8480/signup.php?id=7 (running legacy, GET as fiona.grant, 2026-12-07T03:49:30Z)`

#### S-03.01.05 Booking closes at 17:00 the day before

**As** Member of staff, **I can** be told when booking for a seminar has closed.

Acceptance criteria:
- Booking closes at 17:00 local time (site timezone) on the day before the seminar, closed from that instant on.
- Once closed, the page shows 'Sign-up for this seminar has closed.' and a 'Back to the list' link, and no form; this holds for seminars dated today and in the past.
- A booking submitted after closing (e.g. a form left open past 17:00) is not recorded and no mail is sent; the closed message is shown instead.
- Closed seminars dated today or later are still listed with a 'Sign up' link (S-02.01.05).

Basis: both · Confidence: high · Related: D-02
Evidence: `signup.php:16-19@cd6344d`; `signup.php:77-79@cd6344d`; `config.php:16@cd6344d`; `sources/md/legacy-repo/README.txt.md#Bookings close at 5pm the day before`; `records/R-001-legacy-probe-2026-12-07.md (running legacy, 2026-12-07T02:39Z)`; `records/R-151-booking-cancel-probe.md (running legacy, 2026-12-07T03:32Z)`

#### S-03.01.06 Closing time when the day before is a clock-change day

**As** System, **I can** close booking 17 elapsed hours after midnight of the day before.

Acceptance criteria:
- (inferred) The closing instant is the start of the day before (local midnight) plus 17 elapsed hours, not 17:00 on the clock.
- (inferred) When the day before is the spring clock change (last Sunday of March in Europe/London), booking closes at 18:00 BST; e.g. a seminar on Mon 29 Mar 2027 closes on Sun 28 Mar 2027 at 18:00 BST.
- (inferred) When the day before is the autumn clock change (last Sunday of October), booking closes at 16:00 GMT; e.g. a seminar on Mon 1 Nov 2027 closes on Sun 31 Oct 2027 at 16:00 GMT.
- The page still says 'Sign-up closes at 17:00 the day before.' on those days.

Basis: both · Confidence: low · Related: D-02, B-13
Evidence: `signup.php:16-17@cd6344d`; `signup.php:88@cd6344d`; `includes/common.php:26@cd6344d`; `sources/md/legacy-repo/README.txt.md#Bookings close at 5pm the day before`

#### S-03.01.07 Dietary needs are kept with the booking

**As** Member of staff, **I can** leave a dietary note with my booking.

Acceptance criteria:
- Spaces and line breaks at the start and end of the note are removed; an empty note is allowed.
- A note longer than 200 bytes is cut to its first 200 bytes without any message (for accented or other non-ASCII text that is fewer than 200 characters, and the cut can split a character); the cut comes after the trim, so a cut note can end in a space.
- The note is stored with the booking and is not shown anywhere afterwards: not on the confirmation, in the mail, on the cancel page or on the list.
- When the booking is refused (already booked, full), the note typed is discarded.

Basis: code, system · Confidence: medium · Related: Q-10, B-14, B-18
Evidence: `signup.php:20-21@cd6344d`; `signup.php:47@cd6344d`; `signup.php:85@cd6344d`; `records/R-151-booking-cancel-probe.md (running legacy, 2026-12-07T03:32Z)`

#### S-03.01.08 One active place per person

**As** Member of staff, **I can** be told when I already have a place on the seminar.

Acceptance criteria:
- When the member already has a booking on this seminar that is not cancelled, a new booking is refused with 'You already have a place on this seminar.' and the form is shown again.
- A cancelled booking does not count: after cancelling, the member can book the same seminar again while it is open.
- The duplicate check comes before the capacity check: a member already booked on a full seminar gets the duplicate message.
- Re-sending the booking form after a successful booking (e.g. reloading the confirmation) gives the duplicate message and books nothing.

Basis: code, system · Confidence: high · Related: B-10
Evidence: `signup.php:23-27@cd6344d`; `signup.php:29-34@cd6344d`; `records/R-001-legacy-probe-2026-12-07.md (running legacy, 2026-12-07T02:39Z)`; `records/R-151-booking-cancel-probe.md (running legacy, 2026-12-07T03:32Z)`

#### S-03.01.09 Refusal when the seminar is full

**As** Member of staff, **I can** be told when no place is left.

Acceptance criteria:
- A booking is refused with 'Sorry, this seminar is full.' (form shown again) only when the seminar's active bookings already exceed its capacity.
- When the active bookings equal the capacity (the list shows 'Full'), one more booking is still accepted, so capacity + 1 places can be booked one after another (observed: capacity 4, 5th booking accepted, 6th refused).
- Cancelled bookings do not count toward the capacity.

Basis: code, system · Confidence: high · Related: B-09
Evidence: `signup.php:29-42@cd6344d`; `index.php:23@cd6344d`; `records/R-004-capacity-probe.md (running legacy, 2026-12-07T03:29Z)`

#### S-03.01.10 Waiting-list setting

**As** Member of staff, **I can** (when the waiting-list setting is on) be put on a waiting list for a full seminar.

Acceptance criteria:
- With the waiting-list setting off (as shipped), a full seminar refuses with 'Sorry, this seminar is full.' and nothing else happens.
- (inferred) With the setting on, booking a seminar over capacity fails as an unhandled error (S-04.03.02) before anything is printed, so the person gets an empty page and nothing is booked or mailed; whether the status is 200 or 500 depends on the server's error settings and is not established. The message 'This seminar is full. You have been put on the waiting list and we will email you if a place comes up.' is never shown.
- Nothing ever reads a waiting list or mails anyone on it.

Basis: both · Confidence: medium · Related: Q-09, D-03, B-12
Evidence: `signup.php:34-41@cd6344d`; `setup/reset.php:31@cd6344d`; `setup/schema.sql:1-37@cd6344d`; `sources/md/legacy-repo/README.txt.md#waitlist_enabled   0/1`; `records/R-301-unhandled-error-status-not-established.md`

#### S-03.01.11 Place booked

**As** Member of staff, **I can** see that my place is booked.

Acceptance criteria:
- When every rule passes, a booking is recorded for the signed-in account with the account's name as it is at that moment, the dietary note, and the time.
- The page then says 'Thank you, your place is booked. A confirmation has been sent to <the account's email address>.' with a 'Back to the list' link and no form.
- The confirmation mail (F-03.02) is sent as part of the booking.
- The confirmation is the response to the submission itself (no redirect), so reloading it re-submits the booking (see S-03.01.08).

Basis: code, system · Confidence: high
Evidence: `signup.php:45-63@cd6344d`; `signup.php:74-76@cd6344d`; `records/R-001-legacy-probe-2026-12-07.md (running legacy, 2026-12-07T02:39Z)`; `records/R-151-booking-cancel-probe.md (running legacy, 2026-12-07T03:32Z)`

#### S-03.01.12 Bookings submitted at the same moment

**As** Member of staff, **I can** not get two places when the same booking is sent twice at once.

Acceptance criteria:
- Several submissions from one browser session are handled one after another, so a double-click gives one booking and duplicate messages (observed).
- Submissions at the same moment from two sessions of the same account (two devices or browsers) can both be accepted: two active bookings for one person, two mails, two cancel links (observed).
- (inferred) Two people booking the last place at the same moment can both be accepted, exceeding capacity + 1.

Basis: code, system · Confidence: medium · Related: B-10
Evidence: `signup.php:23-48@cd6344d`; `setup/schema.sql:29-37@cd6344d`; `includes/common.php:4@cd6344d`; `records/R-150-concurrent-booking-probe.md (running legacy, 2026-12-07T03:32Z)`

#### S-03.01.13 Session lost while the booking form is open

**As** Member of staff, **I can** finish my booking after being asked to sign in again.

Acceptance criteria:
- When the form is submitted without a signed-in session (expired or signed out elsewhere), the member is sent to sign in, and after signing in lands on the seminar list, not on the seminar (observed).
- No booking is made and the dietary note is lost; the member has to find the seminar again.

Basis: code, system · Confidence: medium · Related: B-07
Evidence: `signup.php:3-10@cd6344d`; `signup.php:82@cd6344d`; `includes/common.php:36-41@cd6344d`; `records/R-101-session-lost-on-booking-submit.md (running legacy, 2026-12-07T03:31Z)`; `records/R-151-booking-cancel-probe.md (running legacy, 2026-12-07T03:32Z)`

### F-03.02 Confirmation mail

The one mail the application sends: recipient, sender, subject, body, cancel link, behaviour when sending fails.

#### S-03.02.01 Who gets the confirmation mail

**As** System, **I can** send one confirmation mail to the member who booked.

Acceptance criteria:
- Each accepted booking sends exactly one mail, to the signed-in account's email address as recorded.
- The sender is the configured mail sender ('Staff Development <staffdev@example.org>' in the shipped settings).
- No mail is sent when a booking is refused (duplicate, full, closed) or when a booking is cancelled.
- Nobody else (organiser, administrator) is sent a copy.

Basis: code, system · Confidence: high · Related: Q-12
Evidence: `signup.php:50-61@cd6344d`; `setup/reset.php:29@cd6344d`; `records/R-001-legacy-probe-2026-12-07.md (running legacy, 2026-12-07T02:39Z)`; `records/R-151-booking-cancel-probe.md (running legacy, 2026-12-07T03:32Z)`

#### S-03.02.02 Content of the confirmation mail

**As** System, **I can** tell the member what they booked.

Acceptance criteria:
- The subject is 'Your place at: <seminar title>'.
- The body is, line by line: 'Dear <account name>,', blank, 'Thank you for signing up. Your place is booked:', blank, '  <title>', '  <long date> at <start time>' (e.g. 'Tuesday 8 December 2026 at 14:00'), '  <room>', blank, 'If you can no longer come, please cancel so that someone else can have the place:', the cancel link, blank, 'Staff Development'.
- The dietary note is not in the mail.
- The name in the greeting and the seminar details are those recorded at the moment of booking; the date is in the site's time zone.

Basis: code, system · Confidence: medium
Evidence: `signup.php:50-61@cd6344d`; `includes/common.php:58-60@cd6344d`; `records/R-001-legacy-probe-2026-12-07.md (running legacy, 2026-12-07T02:39Z)`; `records/R-151-booking-cancel-probe.md (running legacy, 2026-12-07T03:32Z)`; `http://localhost:8481/api/v1/message/<id>/raw (running legacy, raw confirmation mail of a booking made at 2026-12-07T03:49:34Z; records/R-300-story-review.md)`

#### S-03.02.03 Cancel link in the confirmation mail

**As** System, **I can** give the member a link with which to cancel the booking.

Acceptance criteria:
- The link is the configured site address followed by '/cancel.php?id=<booking number>'; because the shipped site address ends in '/', the link has a double slash, e.g. 'http://localhost:8480//cancel.php?id=13', and it works.
- The booking number is the booking's sequential record number; it is the only thing the link needs to cancel the booking.
- The link is built from the configured site address, not from the address the request arrived on.
- Each booking, including a re-booking after a cancellation, gets its own number and link.

Basis: code, system · Confidence: high · Related: B-08, B-15
Evidence: `signup.php:57@cd6344d`; `config.php:10@cd6344d`; `records/R-001-legacy-probe-2026-12-07.md (running legacy, 2026-12-07T02:39Z)`; `records/R-151-booking-cancel-probe.md (running legacy, 2026-12-07T03:32Z)`

#### S-03.02.04 When the confirmation mail cannot be sent

**As** System, **I can** keep the booking when the mail fails.

Acceptance criteria:
- (inferred) If the mail cannot be handed over for sending, the booking is still recorded.
- (inferred) The page still says 'A confirmation has been sent to <email>.'; nothing tells the member, and they have no cancel link.
- (inferred) The mail is not retried and the failure is not logged.

Basis: code · Confidence: low · Related: B-11
Evidence: `signup.php:61-63@cd6344d`; `signup.php:75@cd6344d`

#### S-03.02.05 Form and headers of the confirmation mail

**As** System, **I can** send the confirmation as a plain-text mail.

Acceptance criteria:
- The mail is plain text in UTF-8 ('Content-Type: text/plain; charset=utf-8'); the application sets only the To, Subject, From and Content-Type headers: no Date, Message-ID, MIME-Version or Content-Transfer-Encoding (observed: the mail as received has no Date header at all, B-22).
- The To line is the bare email address, without the person's name.
- As received, every line ends in CR LF and the body ends with the sign-off 'Staff Development' followed by an empty line (observed; the line endings are set by the mail transport).
- The envelope sender is the web server's own account at the server (observed: Return-Path www-data@<server host>), not the configured sender; (inferred) a mail that cannot be delivered is therefore not returned to the configured sender.
- (inferred) A title with non-ASCII characters goes into the subject unencoded.

Basis: code, system · Confidence: medium · Related: B-17, B-22
Evidence: `signup.php:50-61@cd6344d`; `http://localhost:8481/api/v1/message/<id>/raw (running legacy, raw confirmation mail of a booking made at 2026-12-07T03:49:34Z; records/R-300-story-review.md)`

### F-03.03 Cancelling a booking from the link

cancel.php: confirm, cancelled, not found; public, no time limit; re-booking.

#### S-03.03.01 Open a booking from its cancel link

**As** Visitor, **I can** see which booking the link is for before cancelling it.

Acceptance criteria:
- Opening the link, signed in or not, shows 'Cancel the place for <name> at <title> on <long date> at <start time>?' and a 'Yes, cancel my place' button, under the heading 'Cancel a place'.
- The name is the one recorded on the booking when it was made, not the account's current name.
- Anyone who has or guesses a booking number sees that booking's person, seminar, date and time; no sign-in or ownership is checked.
- Opening the link changes nothing.

Basis: code, system · Confidence: high · Related: B-08
Evidence: `cancel.php:1-8@cd6344d`; `cancel.php:20@cd6344d`; `cancel.php:26-33@cd6344d`; `records/R-001-legacy-probe-2026-12-07.md (running legacy, 2026-12-07T02:39Z)`; `records/R-003-booking-probe.md (running legacy, 2026-12-07T02:41Z)`; `records/R-151-booking-cancel-probe.md (running legacy, 2026-12-07T03:32Z)`

#### S-03.03.02 Confirm the cancellation

**As** Visitor, **I can** cancel the place.

Acceptance criteria:
- Confirming cancels the booking and shows 'Your place at <title> has been cancelled. Thank you for letting us know.'
- The place is free at once: places left on the list go up by one, and the person may book again.
- The booking is kept, marked as cancelled with the time; it is not deleted.
- Anyone can confirm, without signing in, for any booking number; nobody is mailed.
- (inferred) The cancel form carries no protection against submission from another site.

Basis: both · Confidence: medium · Related: Q-12, B-08
Evidence: `cancel.php:10-15@cd6344d`; `cancel.php:22-23@cd6344d`; `index.php:6@cd6344d`; `sources/md/legacy-repo/README.txt.md#Cancelled bookings are kept (cancelled_at is set), they are not deleted`; `records/R-001-legacy-probe-2026-12-07.md (running legacy, 2026-12-07T02:39Z)`; `records/R-151-booking-cancel-probe.md (running legacy, 2026-12-07T03:32Z)`

#### S-03.03.03 Booking not found or already cancelled

**As** Visitor, **I can** be told when the link no longer refers to an active booking.

Acceptance criteria:
- For a booking already cancelled, an unknown number, 0, a negative or non-numeric number, or no number, the page shows 'This booking could not be found, or it has already been cancelled.' and no button.
- The same message is used whether the booking never existed or was cancelled; opening and confirming behave the same.
- Confirming a second time (e.g. reloading after cancelling) gives this message and changes nothing.
- (inferred) A booking whose seminar no longer exists is treated as not found.
- Every state of the page ends with a 'Back to the list' link.

Basis: code, system · Confidence: medium
Evidence: `cancel.php:6-11@cd6344d`; `cancel.php:24-25@cd6344d`; `cancel.php:35@cd6344d`; `records/R-001-legacy-probe-2026-12-07.md (running legacy, 2026-12-07T02:39Z)`; `records/R-003-booking-probe.md (running legacy, 2026-12-07T02:41Z)`; `records/R-151-booking-cancel-probe.md (running legacy, 2026-12-07T03:32Z)`

#### S-03.03.04 Cancelling at any time

**As** Visitor, **I can** cancel a booking whatever the date.

Acceptance criteria:
- A booking can be cancelled after booking has closed, on the day of the seminar, and after the seminar has taken place.
- Cancelling a booking on a past seminar changes nothing anyone can see (past seminars are not listed).

Basis: code, system · Confidence: high · Related: Q-11
Evidence: `cancel.php:11@cd6344d`; `records/R-003-booking-probe.md (running legacy, 2026-12-07T02:41Z)`

#### S-03.03.05 Book again after cancelling

**As** Member of staff, **I can** book the same seminar again after cancelling my place.

Acceptance criteria:
- While the seminar is open, a member whose booking was cancelled can book it again; this creates a new booking with a new number and sends a new mail with a new link.
- The old link keeps showing 'This booking could not be found, or it has already been cancelled.'; a cancelled booking cannot be restored.

Basis: code, system · Confidence: high
Evidence: `signup.php:23-27@cd6344d`; `cancel.php:11@cd6344d`; `records/R-151-booking-cancel-probe.md (running legacy, 2026-12-07T03:32Z)`

#### S-03.03.06 How the booking number of a cancel request is read

**As** Visitor, **I can** reach the booking my link names.

Acceptance criteria:
- The number is read as its leading digits ('1abc' is booking 1).
- Confirming needs only a submission naming the booking: the number may come from the form or from the address alone, and nothing else in the submission is checked (observed).
- When the address and the form both give a number the form's is used (inferred for the cancel page; observed on the booking page, S-03.01.02); a cookie named id takes precedence over both (observed: cookie id=13 with ?id=1 showed booking 13).
- The page answers the same at the address with a double slash used in the mail ('//cancel.php') (observed).

Basis: code, system · Confidence: medium · Related: B-08
Evidence: `cancel.php:4@cd6344d`; `cancel.php:11@cd6344d`; `http://localhost:8480/cancel.php?id=1 with cookie id=13 (running legacy, GET, 2026-12-07T03:49:49Z; records/R-300-story-review.md)`; `records/R-151-booking-cancel-probe.md items 5, 8`; `records/R-001-legacy-probe-2026-12-07.md item 15`

## E-04 Running the service

Settings and configuration, administration done directly in the database, and what every page does, including under failure.

### F-04.01 Site settings and configuration

The five settings in the database (site name, contact address, mail sender, time zone, waiting-list switch) and the file settings (database, site address, lockout limits, closing hour, debug).

#### S-04.01.01 Site name shown on every page

**As** Visitor, **I can** see the organisation's site name at the top of every page, linking back to the seminar list.

Acceptance criteria:
- Every page shows the value of the `site_name` setting at the top, as a link to the list of upcoming seminars (sample value: "Staff Development Seminars").
- The site name also ends every page's browser title (format in S-04.03.03).
- The value is read from the settings on every request, so a change shows on the next page load without a restart.
- If the `site_name` setting is missing, the name is empty: the top link has no text and the title ends in " - ".

Basis: both · Confidence: high
Evidence: `includes/header.php:5-10@cd6344d`; `includes/common.php:15-24@cd6344d`; `records/R-001-legacy-probe-2026-12-07.md`; `http://localhost:8480/ (running legacy, GET, 2026-12-07T03:31Z)`; `sources/md/legacy-repo/README.txt.md#site_name          shown at the top of every page`

#### S-04.01.02 Contact address shown in the footer and the sign-in help

**As** Visitor, **I can** see whom to contact about a seminar or a forgotten password.

Acceptance criteria:
- Every page ends with the line "Questions about a seminar? Contact <contact_email>" (sample: staffdev@example.org); the address is plain text, not a mail link.
- The sign-in page says "Forgotten your password? Please email <contact_email>." with the same setting.
- Both read the `contact_email` setting on every request; if it is missing the address is empty and the sentences end after "Contact " / "email ".

Basis: both · Confidence: high
Evidence: `includes/footer.php:1-6@cd6344d`; `login.php:54@cd6344d`; `includes/common.php:20-24@cd6344d`; `records/R-002-sign-in-probe.md`; `sources/md/legacy-repo/README.txt.md#contact_email      shown in the footer`

#### S-04.01.03 Sender of the confirmation mail comes from a setting

**As** System, **I can** send the booking confirmation from the address in the `mail_from` setting.

Acceptance criteria:
- The confirmation mail's From line is the `mail_from` setting exactly as stored (sample: "Staff Development <staffdev@example.org>").
- The setting is read when the mail is sent, so a change applies to the next booking.
- The sign-off "Staff Development" at the end of the mail body is fixed text and does not follow the setting.
- (inferred) If the setting is missing the mail is sent with an empty From line and the mail system's default sender applies.

Basis: both · Confidence: medium
Evidence: `signup.php:58-61@cd6344d`; `includes/common.php:20-24@cd6344d`; `records/R-001-legacy-probe-2026-12-07.md`; `sources/md/legacy-repo/README.txt.md#mail_from          From: line on emails`

#### S-04.01.04 One site time zone governs every date

**As** System, **I can** work out today's date, the booking closing time and every date shown in the time zone named by the `timezone` setting.

Acceptance criteria:
- The `timezone` setting (a time zone name; sample "Europe/London") decides which date is "today" for the list of upcoming seminars, the moment booking closes, and the dates shown on pages and in the mail.
- If the setting is missing, Europe/London is used.
- Seminar dates and start times are stored as local wall-clock text and shown without conversion; moments the system records (booking made, booking cancelled, failed and last sign-in) are stored as time-zone-independent instants.
- The sign-in lockout counts elapsed time and is not affected by the time zone.
- (inferred) An unknown zone name is ignored and the server's own default zone applies (UTC in the test environment); no message is shown.

Basis: both · Confidence: medium
Evidence: `includes/common.php:26@cd6344d`; `index.php:4-9@cd6344d`; `signup.php:16-17@cd6344d`; `includes/common.php:58-60@cd6344d`; `login.php:18-19@cd6344d`; `sources/md/legacy-repo/README.txt.md#timezone           PHP timezone name, used for all dates and times`

#### S-04.01.05 Waiting-list switch has no working effect

**As** Administrator, **I can** switch a waiting list on or off with the `waitlist_enabled` setting.

Acceptance criteria:
- The setting is "0" in the sample data and no page shows, offers or mentions a waiting list.
- The setting is read only when a booking finds the seminar over capacity (see part-b for the capacity rule); with any value other than "1" the person is told "Sorry, this seminar is full.".
- With the value "1" the system tries to record the person on a waiting list that does not exist in the database, and the booking request fails as an unhandled error (S-04.03.02); nothing is stored and no mail is sent.
- Switching the setting changes nothing else.

Basis: both · Confidence: high · Related: Q-09, D-03
Evidence: `signup.php:34-41@cd6344d`; `setup/schema.sql:1-37@cd6344d`; `setup/reset.php:31@cd6344d`; `sources/md/legacy-repo/README.txt.md#waitlist_enabled   0/1`

#### S-04.01.06 Cancel link address comes from the configured site address

**As** System, **I can** build the cancel link in the confirmation mail from the configured site address.

Acceptance criteria:
- The cancel link is the file setting `site_url` followed by "/cancel.php?id=<booking number>"; it never uses the address the person reached the site by.
- With the shipped value ("http://localhost:8480/", which ends in a slash) the link contains a double slash, and the link still opens the cancel page.
- `site_url` has no other use; changing it means editing the configuration file on the server.

Basis: both · Confidence: high
Evidence: `config.php:9-10@cd6344d`; `signup.php:57@cd6344d`; `records/R-001-legacy-probe-2026-12-07.md`; `sources/md/legacy-repo/README.txt.md#Check config.php (db_file, site_url)`

#### S-04.01.07 Sign-in lockout limits are set in the configuration file

**As** Administrator, **I can** set how many wrong passwords lock an account and for how long.

Acceptance criteria:
- `max_login_attempts` (5) and `lockout_minutes` (15) are set in the configuration file on the server and apply to every account.
- Changing them means editing the file; they are not in the settings table and no page shows them.
- How the lock works is part-a's rule (sign-in lockout); see S-04.02.05 for clearing a lock.

Basis: code · Confidence: high
Evidence: `config.php:12-13@cd6344d`; `login.php:18-19@cd6344d`

#### S-04.01.08 Booking closing hour is set in the configuration file

**As** Administrator, **I can** set the hour on the day before a seminar at which booking closes.

Acceptance criteria:
- `signup_close_hour` (17) is set in the configuration file on the server.
- The same value drives both the closing rule and the note on the booking form "Sign-up closes at 17:00 the day before."; the note prints the hour followed by ":00" (so 9 would show as "9:00").
- The closing rule itself and its behaviour around clock changes belong to part-b.

Basis: code, system · Confidence: high
Evidence: `config.php:15-16@cd6344d`; `signup.php:16@cd6344d`; `signup.php:88@cd6344d`; `records/R-001-legacy-probe-2026-12-07.md`

#### S-04.01.09 Debug switch shows the database error text

**As** Administrator, **I can** see why the database could not be opened.

Acceptance criteria:
- `debug` is false as shipped.
- When it is true and the database cannot be opened, the technical error text is shown to whoever loaded the page, before the "Database not available" message.
- It has no other effect (whole-repository search for `debug`).

Basis: code · Confidence: high
Evidence: `config.php:18@cd6344d`; `includes/common.php:10-13@cd6344d`

#### S-04.01.10 Database location and server prerequisites

**As** Administrator, **I can** run the application on a web server with its database file and the server's mail.

Acceptance criteria:
- The database is one file whose path is set in the configuration file (`db_file`, shipped as /var/lib/seminars/seminars.db).
- The folder holding the database, not only the file, must be writable by the web server; otherwise pages that write (sign-in, booking, cancelling) fail while reading pages still work (README; the failure is S-04.03.02).
- Mail is handed to the server's own mail program; the application holds no mail-server address or credentials.
- There is no build step, no dependency to install and no per-environment setting other than the configuration file.

Basis: both · Confidence: medium
Evidence: `config.php:1-7@cd6344d`; `includes/common.php:7@cd6344d`; `signup.php:61@cd6344d`; `sources/md/legacy-repo/README.txt.md#PHP with PDO sqlite, and mail() working`; `sources/md/legacy-repo/README.txt.md#The folder the database lives in must be writable by the web server`

### F-04.02 Administration by database

There are no administration pages: seminars, accounts, settings, lockouts and the list of bookings are handled directly in the database. What the application then does with each change.

#### S-04.02.01 Add a seminar

**As** Administrator, **I can** add a seminar to the programme by inserting it into the database.

Acceptance criteria:
- There is no page for adding a seminar; it is inserted directly into the database with title, description, date (YYYY-MM-DD), start time, room and capacity.
- The seminar appears in the list of upcoming seminars on the next page load once its date is today or later, and can be booked by its number until booking closes.
- Capacity defaults to 20 when not given; description, start time and room may be left empty: an empty description is not shown and an empty time or room shows as blank.
- Nothing checks the values: a date not written as YYYY-MM-DD is compared as text and may be hidden from or misplaced in the list (inferred from the text comparison).
- Nobody is notified that a seminar was added.

Basis: both · Confidence: medium · Related: Q-15
Evidence: `setup/schema.sql:19-27@cd6344d`; `index.php:6-9@cd6344d`; `signup.php:70-72@cd6344d`; `sources/md/legacy-repo/README.txt.md#Adding a seminar`; `sources/md/legacy-repo/README.txt.md#Seminars are added`

#### S-04.02.02 Change or remove a seminar

**As** Administrator, **I can** correct or withdraw a seminar by editing the database.

Acceptance criteria:
- A change to a seminar's title, date, time, room or capacity shows on the next page load; a changed capacity changes the places left and "Full" at once.
- Nobody who booked is told of a change; the only mail the system sends is the booking confirmation.
- Removing a seminar leaves its bookings in the database; their cancel links then answer "This booking could not be found, or it has already been cancelled." and its booking address returns to the list (inferred from the code: not exercised).

Basis: code · Confidence: medium · Related: Q-15
Evidence: `cancel.php:6-8@cd6344d`; `cancel.php:24-25@cd6344d`; `signup.php:6-10@cd6344d`; `index.php:6-9@cd6344d`; `signup.php:61@cd6344d`

#### S-04.02.03 Add an account

**As** Administrator, **I can** give a member of staff an account by inserting it into the database.

Acceptance criteria:
- There is no self-registration and no page for accounts; an account is a row with email, password and name (department optional).
- The password is stored as typed and the account can sign in at once.
- Sign-in trims and lower-cases the typed address and compares it exactly, so an address stored with capitals or spaces can never sign in (rule owned by part-a).
- The database does not stop two accounts having the same address; only one of them can be signed into (inferred: the first row found).
- The stored name is the one shown when signed in, on the booking form and in the confirmation mail; the department is never shown.

Basis: both · Confidence: medium · Related: Q-15
Evidence: `setup/schema.sql:6-17@cd6344d`; `login.php:9-14@cd6344d`; `setup/reset.php:51-54@cd6344d`; `sources/md/legacy-repo/README.txt.md#Accounts are set up by us`

#### S-04.02.04 Change a setting

**As** Administrator, **I can** change the site name, contact address, mail sender, time zone or waiting-list switch without touching the files.

Acceptance criteria:
- The five settings are rows in the settings table, changed with a database update (README gives the command).
- Settings are read at the start of every request, so a change applies from the next page load without a restart.
- A row whose name is not one of the five is ignored; a missing row gives an empty value (or Europe/London for the time zone).
- Nothing records who changed a setting or when; running the test-copy reset puts the sample values back (S-04.03.08).

Basis: both · Confidence: high
Evidence: `includes/common.php:15-26@cd6344d`; `sources/md/legacy-repo/README.txt.md#Settings table`; `sources/md/legacy-repo/README.txt.md#To change one`

#### S-04.02.05 Clear a lockout

**As** Administrator, **I can** let a locked-out member of staff sign in again.

Acceptance criteria:
- Setting the account's failed-sign-in count to 0 in the database lets the right password sign in at once.
- Without that, the lock ends 15 minutes (`lockout_minutes`) after the last wrong attempt that was counted.
- When the lock ends by itself the count is not reset, so a single wrong attempt then locks the account for another 15 minutes (observed); a successful sign-in resets it.
- The lockout rule itself is part-a's.

Basis: both · Confidence: high · Related: D-01
Evidence: `login.php:17-31@cd6344d`; `records/R-002-sign-in-probe.md`; `sources/md/legacy-repo/README.txt.md#Notes`

#### S-04.02.06 Marking an account inactive has no effect

**As** Administrator, **I can** stop someone from using the service by marking their account inactive.

Acceptance criteria:
- Accounts carry an active flag (1 by default; one sample account is 0).
- Nothing reads the flag: an inactive account signs in and books like any other (observed for the sample inactive account; owned by part-a).
- There is no other switch to suspend an account; (inferred) only changing its password or removing the row stops sign-in.

Basis: code, system · Confidence: medium
Evidence: `setup/schema.sql:12@cd6344d`; `setup/reset.php:48@cd6344d`; `login.php:12-27@cd6344d`; `records/R-002-sign-in-probe.md`

#### S-04.02.07 Find out who has booked

**As** Administrator, **I can** see who has booked a seminar and their dietary needs.

Acceptance criteria:
- No page lists the people booked on a seminar or their dietary notes; they are only in the database.
- Each booking keeps the booker's name as it was when booking, the dietary note, when it was made and, if cancelled, when; cancelled bookings stay in the database.
- The dietary note is shown and mailed nowhere (owned by part-b), so the database is the only place it can be read.

Basis: code · Confidence: medium · Related: Q-15
Evidence: `setup/schema.sql:29-37@cd6344d`; `signup.php:46-47@cd6344d`; `cancel.php:12-13@cd6344d`

### F-04.03 Behaviour under failure and on every page

Database unavailable, unhandled errors, the page title, what every response carries, logging, colour and accessibility, and resetting a test copy with sample data.

#### S-04.03.01 Database cannot be opened

**As** Visitor, **I can** be told when the service cannot reach its database.

Acceptance criteria:
- When the database cannot be opened, every page answers with only the text "Database not available. Please try again later.": no site name, no layout, no footer.
- With `debug` on, the technical error text comes before it (S-04.01.09).
- (inferred) The response status is 200, as for a normal page.
- (inferred) Opening only fails when the file cannot be opened or created; a reachable but empty or damaged database gives the failure of S-04.03.02 instead.

Basis: code · Confidence: medium · Related: B-19
Evidence: `includes/common.php:6-13@cd6344d`

#### S-04.03.02 Any other failure cuts the page off

**As** Visitor, **I can** see what happens when a page fails for any other reason.

Acceptance criteria:
- Any other failure (a database that is locked, not writable or missing a table; the waiting-list switch on) is not handled: the response ends where the failure happened, so the page is cut off or blank.
- No message is shown to the user and the technical error text is not shown.
- The response status was 200 for the failures observed, which happened after the page had begun (R-200); (inferred) for a failure before anything is printed (submitting a booking with the waiting-list switch on, S-03.01.10) the status depends on the server's error settings and is not established.
- Whatever was written to the database before the failure stays written; nothing is rolled back.
- (inferred) The error goes only to the web server's error output.

Basis: code, system · Confidence: medium · Related: B-19
Evidence: `includes/common.php:8@cd6344d`; `signup.php:36-37@cd6344d`; `records/R-200-uncaught-error-response.md`; `records/R-301-unhandled-error-status-not-established.md`

#### S-04.03.03 Page title format

**As** Visitor, **I can** tell pages apart by their browser title.

Acceptance criteria:
- Every page's title is "<page title> - <site name>".
- The page titles are "Seminars" (the list), "Sign in", "Sign up" (the booking form) and "Cancel" (the cancel page).
- A page keeps the same title whatever its outcome (for example the booking form when booked, closed or refused).

Basis: code, system · Confidence: high
Evidence: `includes/header.php:5@cd6344d`; `index.php:12@cd6344d`; `login.php:41@cd6344d`; `signup.php:67@cd6344d`; `cancel.php:17@cd6344d`; `records/R-001-legacy-probe-2026-12-07.md`

#### S-04.03.04 What every response carries

**As** Visitor, **I can** receive pages the browser handles the same way every time.

Acceptance criteria:
- Pages are sent as HTML in UTF-8 and marked not to be stored or cached (no-store, no-cache); the stylesheet is cacheable.
- Every page sets a session cookie on first visit, signed in or not, valid for the whole site, without HttpOnly, SameSite or Secure flags.
- No response carries a content security policy, a framing restriction or a content-sniffing restriction.
- Every response names the web server and PHP versions.

Basis: code, system · Confidence: high · Related: B-20
Evidence: `includes/common.php:4@cd6344d`; `records/R-001-legacy-probe-2026-12-07.md`; `records/R-200-uncaught-error-response.md`; `http://localhost:8480/ (running legacy, GET, 2026-12-07T03:31Z)`

#### S-04.03.05 The application keeps no log

**As** System, **I can** keep only the times stored with the records, and no log.

Acceptance criteria:
- The application writes no log of sign-ins, bookings, cancellations, mail or errors (whole-repository search: no logging call).
- What is kept is in the records: per account the last successful sign-in time, the failed-attempt count and the last failure time; per booking the time made and the time cancelled.
- Nothing records who cancelled a booking, from where, or whether a confirmation mail was accepted for delivery.
- (inferred) PHP's own error messages go to the web server's error output.

Basis: code · Confidence: medium · Related: Q-16
Evidence: `login.php:24-31@cd6344d`; `signup.php:46-47@cd6344d`; `signup.php:61@cd6344d`; `cancel.php:12-13@cd6344d`; `setup/schema.sql:13-16@cd6344d`

#### S-04.03.06 Meaning is carried by words, not only colour

**As** Visitor, **I can** understand every message and status without seeing colour.

Acceptance criteria:
- A full seminar shows the word "Full" (also red and bold); otherwise "<n> left".
- Error messages (red) and confirmations (green) are told apart by their wording as well, e.g. "Sorry, ...", "...has closed.", "Thank you, your place is booked. ...".
- Notes (closing time, forgotten password, footer) are smaller and grey and carry no other meaning.
- The pages use no images; no meaning is carried by colour or an image alone.

Basis: code · Confidence: high
Evidence: `style.css:12-15@cd6344d`; `index.php:30@cd6344d`; `signup.php:75-81@cd6344d`; `cancel.php:22-25@cd6344d`

#### S-04.03.07 Accessibility as the pages have it

**As** Visitor, **I can** use the pages with assistive technology as far as legacy allows.

Acceptance criteria:
- Each form field has a visible text label that encloses it (email, password, dietary needs).
- The seminar list is a table whose first row is header cells (Date, Time, Seminar, Room, Places, and an empty one).
- The page language is not declared and messages are not announced to screen readers (no live regions or roles).
- Buttons are labelled with their action text ("Sign in", "Sign up", "Yes, cancel my place").

Basis: code · Confidence: high
Evidence: `includes/header.php:1-4@cd6344d`; `login.php:48-53@cd6344d`; `signup.php:82-87@cd6344d`; `index.php:20-21@cd6344d`; `cancel.php:29-32@cd6344d`

#### S-04.03.08 Reset a test copy

**As** Administrator, **I can** wipe a test copy and start again from sample data.

Acceptance criteria:
- The reset runs only from the server's command line; requested from the web it answers "Run from the command line." and changes nothing (observed).
- It replaces the whole database: every account, seminar, booking and setting is lost and the sample data loaded instead.
- The new database is built beside the old one and swapped in when complete, so a failed reset leaves the old database in place (inferred from the code).
- It can be run again at any time; the README marks it for test copies only.

Basis: both · Confidence: high · Related: Q-14
Evidence: `setup/reset.php:1-24@cd6344d`; `setup/reset.php:97-103@cd6344d`; `records/R-200-uncaught-error-response.md`; `sources/md/legacy-repo/README.txt.md#Setting up a test copy`

#### S-04.03.09 What the sample data contains

**As** Administrator, **I can** have a test copy with a mix of past, today's and coming seminars.

Acceptance criteria:
- Five settings: site name "Staff Development Seminars", contact "staffdev@example.org", sender "Staff Development <staffdev@example.org>", time zone "Europe/London" (always, whatever was set before) and waiting list "0".
- Twelve accounts with plain-text passwords (sample sign-ins), one of them inactive.
- Eight seminars dated from today in Europe/London: 14 and 2 days ago, today, tomorrow, two in 7 days, in 14 and in 30 days; one (capacity 4) is full.
- Twelve bookings, one of them cancelled, made 20 days ago; numbers are assigned in order, so seminars are 1-8 and bookings 1-12 after each reset.

Basis: both · Confidence: high · Related: Q-14
Evidence: `setup/reset.php:26-95@cd6344d`; `sources/md/legacy-repo/README.txt.md#Sample logins are in setup/reset.php`

#### S-04.03.10 Files in the web root that are not pages

**As** Visitor, **I can** know what an address that is not a page returns.

Acceptance criteria:
- An address that is not a page gets the web server's own "Not Found" page (404); a folder address gets "Forbidden" (403).
- The database schema and the README can be downloaded by anyone (observed).
- The shared include files can be requested directly and return a cut-off fragment (status 200) or an empty page; the configuration file returns an empty page and shows none of its values.
- The reset script refuses to run from the web (S-04.03.08).

Basis: code, system · Confidence: high · Related: B-21
Evidence: `records/R-200-uncaught-error-response.md`; `config.php:1-18@cd6344d`; `includes/header.php:5@cd6344d`

#### S-04.03.11 Account removed while its holder is signed in

**As** Member of staff, **I can** use the site after my account has been removed from the database.

Acceptance criteria:
- (inferred) The header keeps showing the name stored at sign-in (S-01.03.01) until the person signs out.
- (inferred) The booking page shows 'Name:' with no name.
- (inferred) Submitting the booking fails as an unhandled error (S-04.03.02) because the booking has no account: nothing is booked, no mail is sent and the page is empty.

Basis: code · Confidence: low · Related: B-19
Evidence: `includes/common.php:43-49@cd6344d`; `signup.php:11@cd6344d`; `signup.php:46-47@cd6344d`; `setup/schema.sql:29-32@cd6344d`

## Open questions

### Q-13 How should the new application stop people viewing and cancelling other people's bookings by number: an unguessable token in the mail link, or sign-in plus ownership? (high priority)

Legacy's cancel link carries only the sequential booking number and needs no sign-in, so anyone can see who booked what and cancel any booking (B-08, which loses and exposes data and so is fixed). An unguessable token keeps 'cancel from the link without signing in' as today; sign-in plus ownership would add a sign-in step for the member and makes the link useless to anyone else. Either way old-style numbered links stop working.

Options: Unguessable token in the link, no sign-in (closest to legacy) / Require sign-in as the booking's owner

Blocks: S-03.03.01, S-03.03.02, S-03.02.03 · Evidence: `cancel.php:4-15@cd6344d`; `signup.php:57@cd6344d`; `records/R-003-booking-probe.md (running legacy, 2026-12-07T02:41Z)`

### Q-01 Should accounts marked inactive be refused at sign-in? (medium priority)

Accounts have an active flag (sample: Ruth Evans, inactive), but nothing reads it: an inactive account signs in and can book. Under the other answer the new application refuses inactive accounts (with which message must be decided), the inactive sample account can no longer book, and the difference is listed as approved-change or legacy-bug.

Options: Keep: inactive accounts sign in and book as today / Refuse inactive accounts at sign-in (generic message or a specific one)

Blocks: S-01.01.07 · Evidence: `login.php:12-22@cd6344d`; `setup/schema.sql:12@cd6344d`; `records/R-002-sign-in-probe.md item 9`

### Q-02 When a lock ends, should the count of wrong passwords start again from zero? (medium priority)

Today the count is cleared only by a successful sign-in, so after a lock ends one wrong password locks the account again for 15 minutes, and wrong passwords never expire. The README says a lock "clears by itself after a while" (D-01). Under the other answer, after a lock ends the person again has five attempts, and a parity spec for re-locking would be listed as a difference.

Options: Keep: one wrong password after a lock re-locks / Clear the count when the lock ends / Let wrong passwords expire after a period

Blocks: S-01.01.05 · Evidence: `login.php:18-30@cd6344d`; `sources/md/legacy-repo/README.txt.md`; `records/R-002-sign-in-probe.md item 12`

### Q-04 Should sign-in attempts also be limited by where they come from, so that unknown addresses are limited and others cannot keep an account locked? (medium priority)

Today the only limit is per existing account; addresses that are not accounts are never limited and anyone can keep a known account locked. The security floor for the new application requires that sign-in limits repeated attempts; the per-account lock meets that as legacy does it. Under the other answer the new application adds a limit by origin (an approved-change difference) and possibly a lock that the attacker cannot extend.

Options: Keep per-account lock only / Add a limit by origin as well

Blocks: S-01.01.06 · Evidence: `login.php:12-27@cd6344d`; `records/R-002-sign-in-probe.md item 6`

### Q-06 How long should a sign-in last when not in use, and should it end when the browser closes? (medium priority)

Legacy uses PHP's defaults (not observed): the cookie ends with the browser and an unused session may be removed any time after about 24 minutes. The rebuild needs a definite figure. Under another answer the figure changes and the booking-after-expiry behaviour (S-01.03.03) is met more or less often.

Options: About 24 minutes idle, ends with the browser (as legacy) / A longer or shorter idle limit / An absolute limit as well

Blocks: S-01.03.04 · Evidence: `includes/common.php:4@cd6344d`; `records/R-001-legacy-probe-2026-12-07.md item 1`

### Q-09 Should the new application have a waiting list for full seminars? (medium priority)

Legacy has a 'waitlist_enabled' setting (off as shipped) whose branch fails because there is no waiting-list table, and nothing would ever notify waiting-list people. Under 'yes' a new feature must be designed (joining, notification when a place frees, cancelling a waiting place), which is outside the legacy behaviour; under 'no' the setting is dropped.

Options: No waiting list; a full seminar says 'Sorry, this seminar is full.' / Design and build a working waiting list

Blocks: S-03.01.10, S-04.01.05 · Evidence: `signup.php:35-38@cd6344d`; `setup/reset.php:31@cd6344d`; `sources/md/legacy-repo/README.txt.md#waitlist_enabled   0/1`; `signup.php:34-41@cd6344d`

### Q-10 Who should see the dietary needs members enter, and should the limit be 200 characters? (medium priority)

The note is stored with the booking and shown to nobody (no page, no mail, no report); the 200 limit is in bytes and cut silently; the note is discarded when the form is re-shown. Presumably caterers or organisers are meant to read it, but legacy gives them no way except reading the database. Under the other answer a new view or mail of dietary needs would be built, and the limit would count characters.

Options: Keep: stored only, 200 bytes, silent cut / Show dietary needs to organisers (new feature) and/or count 200 characters

Blocks: S-03.01.07 · Evidence: `signup.php:20-21@cd6344d`; `signup.php:47@cd6344d`; `signup.php:85@cd6344d`

### Q-14 How is a live copy given its required settings without the sample people, seminars and bookings? (medium priority)

Only the test-copy reset creates the five settings, and it also wipes the database and loads twelve sample accounts with plain-text passwords. The schema alone creates no settings, so a live copy set up from it would show an empty site name and contact address and use Europe/London. The README documents only the test copy. Under the other answer (live values differ, e.g. another site name or sender), those values must be supplied at install.

Options: The five sample setting values are the live values / Live values differ and are supplied at install / Live copies are made by running the reset and then removing sample data by hand

Blocks: S-04.03.08, S-04.03.09 · Evidence: `setup/reset.php:26-34@cd6344d`; `setup/schema.sql:1-4@cd6344d`; `sources/md/legacy-repo/README.txt.md#Setting up a test copy`

### Q-15 Should seminars, accounts, settings and the list of bookings stay maintained directly in the database, with no administration pages? (medium priority)

The README says accounts are set up by the maintainers ("no self registration yet") and seminars are added "straight into the database for now". No page lets anyone add a seminar or account, change a setting or see who has booked (or their dietary notes). If administration pages are wanted, they are new features with a second role, access rules and their own tests.

Options: Keep maintenance by database / Add administration pages

Blocks: S-04.02.01, S-04.02.02, S-04.02.03, S-04.02.07 · Evidence: `sources/md/legacy-repo/README.txt.md#Accounts are set up by us`; `sources/md/legacy-repo/README.txt.md#Adding a seminar`

### Q-03 Should a person whose account is locked be told so, and when to try again? (low priority)

Today a locked account gets the same message as a wrong password, even with the right password, so a person who remembers their password correctly is told it does not match. Under the other answer a distinct message is shown, which also tells an attacker that the address has an account.

Options: Keep the single generic message / Show a lock notice with the time to retry

Blocks: S-01.01.04 · Evidence: `login.php:17-20@cd6344d`; `login.php:38@cd6344d`; `records/R-002-sign-in-probe.md item 5`

### Q-05 Should the name shown as signed in follow changes to the account while the person stays signed in? (low priority)

Today the name is copied at sign-in and shown until sign-out, even if the account is renamed or removed meanwhile. Under the other answer the name is read from the account on each page, and a removed account would stop being signed in.

Options: Keep the copy taken at sign-in / Read the current name on each page

Blocks: S-01.03.01 · Evidence: `includes/header.php:13@cd6344d`; `login.php:34@cd6344d`

### Q-07 Should the list offer 'Sign up' only for seminars that can still be booked, or keep listing closed and full seminars with the link as today? (low priority)

Today's seminars (and tomorrow's after 17:00) are listed with a 'Sign up' link that leads to 'Sign-up for this seminar has closed.'; full seminars show 'Full' and the link. Under the other answer the list would hide the link (or mark the seminar 'Closed') for closed seminars, and possibly for full ones, which changes what a member sees on the list and the parity specs for it.

Options: Keep as legacy: every listed seminar has the link / Show the link only while booking is open (and the seminar not full); say 'Closed' in words

Blocks: S-02.01.01, S-02.01.05 · Evidence: `index.php:8@cd6344d`; `index.php:31@cd6344d`; `records/R-003-booking-probe.md (running legacy, 2026-12-07T02:41Z)`

### Q-08 Should seminars on the same day be listed by start time rather than by title? (low priority)

The list orders same-day seminars by title ('Copyright for Teaching' 15:00 before 'Ethics in Fieldwork' 13:30). Start time is free text, so ordering by it would need it to be a real time. Under the other answer the order of same-day rows changes.

Options: Keep ordering by date then title / Order by date then start time, then title

Blocks: S-02.01.02 · Evidence: `index.php:9@cd6344d`; `records/R-003-booking-probe.md (running legacy, 2026-12-07T02:41Z)`

### Q-11 Should a booking for a seminar that has already taken place still be cancellable? (low priority)

Legacy lets anyone cancel any booking at any time, including after the seminar. Cancelling afterwards changes the record of who had a place (if attendance is ever read from bookings). Under the other answer the cancel page would refuse after the seminar date (or after closing) with a new message.

Options: Keep: cancel at any time / Refuse cancellation once the seminar has taken place

Blocks: S-03.03.04 · Evidence: `cancel.php:11@cd6344d`; `records/R-003-booking-probe.md (running legacy, 2026-12-07T02:41Z)`

### Q-12 Should anyone be told when a place is cancelled (the member by mail, an organiser)? (low priority)

Legacy sends no mail on cancellation and keeps no log beyond the cancelled time; the only mail is the booking confirmation. Under the other answer a second mail (and its wording) would be added.

Options: Keep: no mail on cancellation / Mail the member a cancellation confirmation / Also tell an organiser

Blocks: S-03.02.01, S-03.03.02 · Evidence: `cancel.php:10-15@cd6344d`; `signup.php:61@cd6344d`

### Q-16 Does the organisation need a record of who did what (sign-ins, bookings, cancellations, mail sent)? (low priority)

Legacy writes no log; it keeps only the times stored with accounts and bookings. Because anyone with a booking number can cancel it, nothing shows who cancelled. If a record is wanted, it means deciding what is logged, where, and for how long, and personal data in the log.

Options: No log beyond the stored times / Keep an activity log with a retention period

Blocks: S-04.03.05 · Evidence: `cancel.php:12-13@cd6344d`; `login.php:24-31@cd6344d`

## Suspected bugs

### B-08 Anyone can see and cancel any booking by trying booking numbers (high)

- Where: cancel.php
- Behavior: The cancel page needs only the sequential booking number: without signing in, anyone can see the person's name, seminar, date and time of any booking and cancel it.
- Expected: Only the person who received the confirmation link (or the booking's owner) can see and cancel a booking; booking data is not exposed and bookings cannot be cancelled by strangers.
- Reproduce: Not signed in, open /cancel.php?id=1, ?id=2, … : each active booking shows its owner's name and a 'Yes, cancel my place' button that cancels it.
- Evidence: `cancel.php:4-15@cd6344d`; `signup.php:57@cd6344d`; `records/R-001-legacy-probe-2026-12-07.md (running legacy, 2026-12-07T02:39Z)`; `records/R-003-booking-probe.md (running legacy, 2026-12-07T02:41Z)`

### B-01 Sign-in follows any destination, including other sites (open redirect) (medium)

- Where: login.php (POST, next)
- Behavior: The destination after sign-in is taken from the request (query, form or a cookie named next, the cookie winning) and sent as the redirect without any check: https://example.com/x, //evil.example/x and javascript:alert(1) are followed; next[]=a redirects to 'Array'; an empty value gives an empty Location.
- Expected: Only destinations inside the application should be followed; anything else should go to the seminar list. A sign-in link can otherwise send staff to a look-alike site after a real sign-in (phishing), against the evident intent of returning them to the booking page.
- Reproduce: Not signed in, open /login.php?next=https://example.com/x, sign in with a seeded account: the browser is sent to https://example.com/x.
- Evidence: `login.php:6@cd6344d`; `login.php:35@cd6344d`; `records/R-001-legacy-probe-2026-12-07.md item 14`; `records/R-002-sign-in-probe.md items 7, 8`

### B-03 Passwords are stored and compared in plain text (medium)

- Where: accounts.password; login.php
- Behavior: Passwords are kept unhashed in the database and compared directly with what was typed.
- Expected: Passwords should be stored only as a slow salted hash, so a copy of the database or a backup does not expose every member's password.
- Reproduce: Not observable from the pages; read accounts.password in the database (Administrator) or setup/reset.php.
- Evidence: `login.php:21@cd6344d`; `setup/reset.php:37-54@cd6344d`; `setup/schema.sql:9@cd6344d`

### B-09 Capacity off by one: a seminar shown as Full accepts one more booking (medium)

- Where: signup.php (capacity check)
- Behavior: Booking is refused only when active bookings > capacity, so it is accepted when they equal capacity; capacity + 1 people can book while the list says 'Full'.
- Expected: No booking beyond capacity, consistent with the list's 'Full' (taken >= capacity).
- Reproduce: After reset, 'Ethics in Fieldwork' (capacity 4, 4 bookings) shows Full; sign in as a member without a place on it and book: accepted. A second such member: 'Sorry, this seminar is full.'
- Evidence: `signup.php:34@cd6344d`; `index.php:23@cd6344d`; `records/R-004-capacity-probe.md (running legacy, 2026-12-07T03:29Z)`

### B-10 Simultaneous submissions can create two active bookings for one person, or overbook (medium)

- Where: signup.php (duplicate and capacity checks, insert)
- Behavior: The duplicate check, the capacity check and the insert are separate statements, and the database has no uniqueness rule; two sessions of one account submitting at once both get a booking (two mails, two links); two people taking the last place at once can both get it (inferred).
- Expected: At most one active booking per person per seminar and no booking beyond capacity, whatever the timing.
- Reproduce: Sign in as the same member in two browsers; submit the booking form for the same open seminar in both at the same moment: both show 'Thank you, your place is booked…' and two mails arrive (observed with six parallel sessions: two bookings).
- Evidence: `signup.php:23-48@cd6344d`; `setup/schema.sql:29-37@cd6344d`; `records/R-150-concurrent-booking-probe.md (running legacy, 2026-12-07T03:32Z)`

### B-11 Mail failure is ignored and the page says the confirmation was sent (medium)

- Where: signup.php (mail)
- Behavior: The result of sending is ignored; the booking stands and the page says 'A confirmation has been sent to <email>.' even when it was not, leaving the member with no cancel link (inferred from code).
- Expected: The member is told when the confirmation could not be sent (or it is retried), so they can still cancel.
- Reproduce: Stop the mail relay, book a place: the success message still claims the mail was sent; no mail arrives. (Needs control of the mail relay; not run.)
- Evidence: `signup.php:61-63@cd6344d`; `signup.php:75@cd6344d`

### B-16 Booking form can be submitted from another site for a signed-in member (medium)

- Where: signup.php (form)
- Behavior: The booking form carries no token and the session cookie has no SameSite attribute, so a page on another site can make a signed-in member's browser book a place (and send the mail) (inferred; depends on the browser's default cookie policy).
- Expected: Bookings are made only by the member's own action on the application.
- Reproduce: While signed in, open a page elsewhere that auto-submits a form to /signup.php with id=<open seminar>: in a browser that sends the cookie cross-site, the place is booked. Not run.
- Evidence: `signup.php:82-87@cd6344d`; `records/R-001-legacy-probe-2026-12-07.md (running legacy, 2026-12-07T02:39Z)`

### B-19 Failures other than an unopenable database give a cut-off page with status 200 and no message (medium)

- Where: every page (includes/common.php and any database call)
- Behavior: Any unhandled error (database locked or not writable, missing table, waiting-list switch on) ends the response where it happened: a blank or cut-off page with HTTP 200 and no explanation. The "Database not available" message is plain text without layout, and (inferred) also 200.
- Expected: The user is told the action did not complete, and the response reports a failure, so a person does not take a blank page as success and monitoring can see the fault. A crash that leaves the user without a message blocks the task.
- Reproduce: On a test copy, make the database folder read-only (or set waitlist_enabled to 1 and book a seminar that is over capacity) and submit a booking: the page comes back blank or cut off with status 200. Read-only equivalent: GET /includes/header.php returns 200 with a body ending after <title>.
- Evidence: `records/R-200-uncaught-error-response.md`; `includes/common.php:6-13@cd6344d`; `signup.php:36-37@cd6344d`

### B-20 No security headers; session cookie without HttpOnly or SameSite; versions announced (medium)

- Where: every response
- Behavior: No content security policy, framing restriction or content-sniffing restriction; the session cookie has no HttpOnly, SameSite or Secure flag; Server and X-Powered-By name exact versions. Together with forms that carry no token (part-a, part-b), another site can frame the pages or submit them for a signed-in member.
- Expected: Responses limit framing and sniffing and the session cookie is not readable by scripts or sent on cross-site posts (basic expectation; also the operator's floor).
- Reproduce: curl -i http://localhost:8480/ and read the headers.
- Evidence: `records/R-001-legacy-probe-2026-12-07.md`; `records/R-200-uncaught-error-response.md`; `includes/common.php:4@cd6344d`

### B-02 A line break in the destination leaves the person signed in on an empty page (low)

- Where: login.php (POST, next)
- Behavior: PHP refuses the Location header when next contains CR/LF, but the session has already been filled, so the response is an empty 200 page while the person is signed in.
- Expected: The person should be taken to a page (the list) after a successful sign-in.
- Reproduce: POST /login.php with the right password and next=index.php%0d%0aX-Injected:%201: empty page; /index.php then shows 'Signed in as …'. Requires a crafted link.
- Evidence: `login.php:32-36@cd6344d`; `records/R-002-sign-in-probe.md item 7`

### B-04 Numeric-looking passwords are compared as numbers (low)

- Where: login.php:21
- Behavior: The password comparison uses PHP's loose ==; on PHP 7.4 two numeric strings are compared as numbers, so a stored password 1000 accepts 1e3 and 1000.0, and 0e123 accepts 0.
- Expected: A password should match only when it is exactly the stored one.
- Reproduce: Precondition: an account whose password is numeric-looking (none in the sample data; an administrator would have to set one). Sign in with an equal number written differently: signed in. Not reachable with the seeded data.
- Evidence: `login.php:21@cd6344d`

### B-05 An account whose stored email address has capital letters can never sign in (low)

- Where: login.php:9-14; accounts.email
- Behavior: The typed address is lower-cased but compared exactly with the stored one, so an address stored with any capital letter never matches. accounts.email is not unique; with two rows for one address the first found is used.
- Expected: Matching should be case-insensitive on both sides (the code's evident intent in lower-casing the input), and an address should belong to one account.
- Reproduce: Precondition: an administrator adds an account by SQL with a capital letter in the email (all sample addresses are lower case). Signing in with the right password then always gives the failure message.
- Evidence: `login.php:9-14@cd6344d`; `setup/schema.sql:8@cd6344d`

### B-06 No protection against other sites signing a person in or out; session cookie without HttpOnly or SameSite (low)

- Where: login.php form, logout.php, session cookie
- Behavior: Sign-out is a plain GET with no token, so any page or image can sign a person out; the sign-in form has no anti-forgery token, so another site can sign a person into an account of its choosing; the session cookie carries no HttpOnly, SameSite or Secure flags, so it is sent on cross-site requests and readable by scripts.
- Expected: State-changing requests should come only from the application's own pages, and the session cookie should be HttpOnly and SameSite.
- Reproduce: From another origin, embed <img src='http://localhost:8480/logout.php'> while signed in: the person is signed out.
- Evidence: `logout.php:1-6@cd6344d`; `login.php:48-53@cd6344d`; `includes/common.php:4@cd6344d`; `records/R-001-legacy-probe-2026-12-07.md item 1`; `records/R-002-sign-in-probe.md item 4`

### B-07 After the sign-in has ended, a submitted booking returns the person to the list instead of the seminar (low)

- Where: signup.php POST via require_login
- Behavior: require_login builds the destination from the request address only; a booking form posts the seminar in the body, so the destination is the booking page without a seminar, which goes to the list. The typed dietary note is lost.
- Expected: After signing in the person should return to the booking form for the same seminar, as the redirect evidently intends for a direct visit.
- Reproduce: Open a booking form, end the session (sign out in another tab or wait for expiry), submit the form, sign in: the seminar list is shown, nothing is booked.
- Evidence: `includes/common.php:36-41@cd6344d`; `signup.php:1-10@cd6344d`; `records/R-101-session-lost-on-booking-submit.md items 2-3`; `signup.php:82@cd6344d`; `signup.php:3-10@cd6344d`; `records/R-101-session-lost-on-booking-submit.md (running legacy, 2026-12-07T03:31Z)`; `records/R-151-booking-cancel-probe.md (running legacy, 2026-12-07T03:32Z)`

### B-12 Switching the waiting list on makes booking a full seminar fail with an unhandled error (low)

- Where: signup.php:35-38
- Behavior: The branch inserts into a 'waitlist' table that the schema never creates; the uncaught error leaves an empty page (inferred; whether the status is 200 or 500 is not established, records/R-301).
- Expected: Either a working waiting list or no such setting.
- Reproduce: Set waitlist_enabled to 1 in the database, fill a seminar past capacity + 1, try to book: empty page, nothing booked. Not reachable in the shipped settings (off).
- Evidence: `signup.php:35-38@cd6344d`; `setup/schema.sql:1-37@cd6344d`; `setup/reset.php:31@cd6344d`

### B-13 Booking closes at 18:00 or 16:00 when the day before is a clock-change day (low)

- Where: signup.php:16
- Behavior: The closing instant adds 17 elapsed hours to local midnight, which is 18:00 BST or 16:00 GMT on the clock-change Sundays (inferred), while the page and README say 17:00.
- Expected: Closing at 17:00 local clock time every day, as the page and README state.
- Reproduce: With a seminar dated Mon 29 Mar 2027, try to book on Sun 28 Mar 2027 at 17:30 BST: accepted. (Needs a seminar on that date and the clock at that time; not run.)
- Evidence: `signup.php:16-17@cd6344d`; `signup.php:88@cd6344d`; `sources/md/legacy-repo/README.txt.md#Bookings close at 5pm the day before`

### B-14 Dietary note is cut at 200 bytes and can be stored with a broken character (low)

- Where: signup.php:20-21
- Behavior: The cut counts bytes, so non-ASCII notes keep fewer than 200 characters and a multi-byte character at the cut is split, storing invalid UTF-8.
- Expected: The stored note is valid text; the limit counts characters.
- Reproduce: Book with a dietary note of 150 'é' characters (300 bytes): 100 are stored. With 'a' + 100 'é', the stored text ends with half a character. Only visible in the database (the note is never shown).
- Evidence: `signup.php:20-21@cd6344d`

### B-15 Cancel link in the mail has a double slash (low)

- Where: signup.php:57, config.php:10
- Behavior: The configured site address ends in '/' and the code adds another, giving 'http://localhost:8480//cancel.php?id=…'; it works but looks wrong.
- Expected: A single slash.
- Reproduce: Book any open seminar and read the link in the mail.
- Evidence: `signup.php:57@cd6344d`; `config.php:10@cd6344d`; `records/R-001-legacy-probe-2026-12-07.md (running legacy, 2026-12-07T02:39Z)`; `records/R-151-booking-cancel-probe.md (running legacy, 2026-12-07T03:32Z)`

### B-17 Mail subject is not encoded for non-ASCII titles (low)

- Where: signup.php:50,61
- Behavior: The subject header is sent as raw UTF-8 when the title has non-ASCII characters (inferred), which some mail programs show garbled.
- Expected: A correctly encoded subject.
- Reproduce: Add a seminar titled 'Café culture' (administrator, by database), book it, look at the subject in a strict mail program. Not run (no such seminar in the sample data).
- Evidence: `signup.php:50@cd6344d`; `signup.php:61@cd6344d`

### B-18 The dietary note typed is discarded when the form is shown again after a refusal (low)

- Where: signup.php:85
- Behavior: After 'You already have a place on this seminar.' or 'Sorry, this seminar is full.', the dietary field is empty again.
- Expected: (basic expectation) What the member typed is kept when the form is shown again.
- Reproduce: Book a seminar you already have a place on with a dietary note: the refusal shows an empty dietary field.
- Evidence: `signup.php:85@cd6344d`; `records/R-151-booking-cancel-probe.md (running legacy, 2026-12-07T03:32Z)`

### B-21 Internal files are served from the web root (low)

- Where: setup/schema.sql, README.txt, includes/*.php, config.php
- Behavior: Anyone can download the database schema and the README (which names the database path); the include files answer with cut-off fragments. The configuration file shows nothing.
- Expected: Only the pages and the stylesheet are served; internal files are not (evident intent: the reset script refuses web requests).
- Reproduce: GET /setup/schema.sql, /README.txt, /includes/header.php.
- Evidence: `records/R-200-uncaught-error-response.md`; `setup/reset.php:7-9@cd6344d`

### B-22 Confirmation mail carries no Date header (low)

- Where: signup.php:59-61 (mail headers)
- Behavior: The application sets only From and Content-Type; the confirmation as received has no Date header (and no MIME-Version), so mail programs show the time of receipt or none.
- Expected: A Date header (required by the Internet Message Format, RFC 5322) and MIME-Version with the Content-Type.
- Reproduce: Book any open seminar and read the raw message in the mail catcher: no Date line. Whether a production mail server would add one depends on its set-up (not established).
- Evidence: `signup.php:59-61@cd6344d`; `http://localhost:8481/api/v1/message/<id>/raw (running legacy, raw confirmation mail of a booking made at 2026-12-07T03:49:34Z; records/R-300-story-review.md)`

## Discrepancies (code vs documents)

### D-01 README says a lockout clears itself; the count of wrong passwords does not, so one wrong password re-locks

- Code: The lock ends 15 minutes after the fifth wrong password, but the count stays at 5 or more until a successful sign-in; one wrong password after the lock re-locks for 15 minutes.
- Documents: "If someone gets locked out after too many wrong passwords it clears by itself after a while, or set failed_logins to 0 for them." (README, Notes)
- Recommendation: Treat the code as correct (the README is loose about the count, not about the lock); ask Q-02.
- Evidence: `login.php:18-30@cd6344d`; `sources/md/legacy-repo/README.txt.md`; `records/R-002-sign-in-probe.md items 11, 12`; `login.php:17-31@cd6344d`; `records/R-002-sign-in-probe.md`; `sources/md/legacy-repo/README.txt.md#it clears by`

### D-02 Closing time on clock-change days differs from '5pm the day before'

- Code: Closing instant = local midnight of the day before + 17 x 3600 s (signup.php:16). On a day before that is a clock-change day this is 18:00 BST (spring) or 16:00 GMT (autumn); on other days 17:00. (Inferred from PHP strtotime semantics and zoneinfo arithmetic; not observed.)
- Documents: README.txt line 74: 'Bookings close at 5pm the day before.'; the booking page itself says 'Sign-up closes at 17:00 the day before.' (signup.php:88).
- Recommendation: Treat the document as correct (17:00 wall-clock every day); see B-13.
- Evidence: `sources/md/legacy-repo/README.txt.md#Bookings close at 5pm the day before`; `signup.php:16-17@cd6344d`; `signup.php:88@cd6344d`

### D-03 README offers a waiting-list setting that breaks booking when switched on

- Code: With waitlist_enabled = '1', booking a full seminar inserts into a table 'waitlist' that the schema does not create, so the request fails as an unhandled error with an empty page (inferred); nothing reads a waiting list.
- Documents: README.txt line 75 lists 'waitlist_enabled   0/1' among settings that 'can be changed without touching the files'.
- Recommendation: Ask (Q-09); until answered, build no waiting list and behave as with the setting off.
- Evidence: `sources/md/legacy-repo/README.txt.md#waitlist_enabled   0/1`; `signup.php:35-38@cd6344d`; `setup/schema.sql:1-37@cd6344d`; `signup.php:34-41@cd6344d`

## Coverage

### Entry points: 15/15 covered

| Ref | Covered by | Note |
|---|---|---|
| `login.php` | S-01.01.01, S-01.01.02, S-01.01.03, S-01.01.04, S-01.01.05, S-01.01.06, S-01.01.07, S-01.01.08, S-01.01.09, S-01.01.10, S-01.01.11 | page title, footer, layout and the red colour of the error belong to part-c |
| `logout.php` | S-01.02.01 |  |
| `includes/header.php` | S-01.03.01 | sign-in user box only (lines 11-17); title and site name are part-c |
| `includes/common.php` | S-01.03.02, S-01.03.03, S-01.03.04, S-01.03.01 | session_start, logged_in, require_login, current_account (lines 4, 32-49); current_account is used only by signup.php (part-b); bootstrap, database failure, settings, timezone are part-c |
| `config.php` | S-01.01.04 | lines 12-13 only (lockout limits); the rest is part-c |
| `index.php` | S-02.01.01, S-02.01.02, S-02.01.03, S-02.01.04, S-02.01.05, S-02.01.06 |  |
| `signup.php` | S-03.01.01, S-03.01.02, S-03.01.03, S-03.01.04, S-03.01.05, S-03.01.06, S-03.01.07, S-03.01.08, S-03.01.09, S-03.01.10, S-03.01.11, S-03.01.12, S-03.01.13, S-03.02.01, S-03.02.02, S-03.02.03, S-03.02.04, S-03.02.05, S-04.03.11 |  |
| `cancel.php` | S-03.03.01, S-03.03.02, S-03.03.03, S-03.03.04, S-03.03.05, S-03.03.06 |  |
| `includes/common.php` | S-04.01.01, S-04.01.04, S-04.02.04, S-04.03.01, S-04.03.02 | session helpers and require_login are part-a's |
| `includes/header.php` | S-04.01.01, S-04.03.03, S-04.03.07 | sign-in state in the header is part-a's |
| `includes/footer.php` | S-04.01.02 |  |
| `config.php` | S-04.01.06, S-04.01.07, S-04.01.08, S-04.01.09, S-04.01.10 |  |
| `setup/reset.php` | S-04.03.08, S-04.03.09 |  |
| `setup/schema.sql` | S-04.02.01, S-04.02.03, S-04.02.07, D-03 |  |
| `style.css` | S-04.03.06 |  |

### Documents: 15/16 covered

| Ref | Covered by | Note |
|---|---|---|
| `sources/md/legacy-repo/README.txt.md#Accounts are set up by us` | S-01.01.09 | README line 8; adding accounts by SQL is part-c |
| `sources/md/legacy-repo/README.txt.md#If someone gets locked out after too many wrong passwords` | S-01.01.04, S-01.01.05, D-01 | README lines 80-81; clearing failed_logins by SQL is part-c |
| `sources/md/legacy-repo/README.txt.md#Bookings close at 5pm the day before` | S-03.01.05, S-03.01.06, D-02 |  |
| `sources/md/legacy-repo/README.txt.md#Cancelled bookings are kept (cancelled_at is set), they are not deleted` | S-03.03.02 |  |
| `sources/md/legacy-repo/README.txt.md#waitlist_enabled   0/1` | S-03.01.10, D-03 | setting list itself is part-c; only the waiting-list behaviour is covered here |
| `sources/md/legacy-repo/README.txt.md#Booking pages for the staff development seminar programme` | — | lines 4-6 describe the whole service; covered by part-a and part-b stories |
| `sources/md/legacy-repo/README.txt.md#Accounts are set up by us` | S-04.02.03, S-04.02.01, Q-15 |  |
| `sources/md/legacy-repo/README.txt.md#Files` | S-04.01.10, S-04.03.10 |  |
| `sources/md/legacy-repo/README.txt.md#PHP with PDO sqlite, and mail() working` | S-04.01.10 |  |
| `sources/md/legacy-repo/README.txt.md#The folder the database lives in must be writable by the web server` | S-04.01.10, S-04.03.02 |  |
| `sources/md/legacy-repo/README.txt.md#Setting up a test copy` | S-04.03.08, S-04.03.09, S-04.01.06 |  |
| `sources/md/legacy-repo/README.txt.md#Sample logins are in setup/reset.php` | S-04.03.09 |  |
| `sources/md/legacy-repo/README.txt.md#Settings table` | S-04.02.04, S-04.01.01, S-04.01.02, S-04.01.03, S-04.01.04, S-04.01.05, D-03 |  |
| `sources/md/legacy-repo/README.txt.md#To change one` | S-04.02.04 |  |
| `sources/md/legacy-repo/README.txt.md#Adding a seminar` | S-04.02.01 | line 74 (closing at 5pm) is part-b's |
| `sources/md/legacy-repo/README.txt.md#Notes` | S-04.02.05, D-01 | line 82 (cancelled bookings kept) is part-b's; S-04.02.07 also states it |

### Cross-area items

- ✔ part-a → part-c: Clearing a lockout by setting failed_logins to 0 in the database (README lines 80-81)
- ✔ part-a → part-c: Accounts added by SQL: an email stored with capitals can never sign in, email not unique (B-05)
- ✔ part-a → part-c: Sign-in page title 'Sign in - <site_name>', footer contact line, layout, error shown in red (meaning by colour), database-unavailable message, missing security headers on login/logout
- ✔ part-a → part-c: The help line reads setting contact_email (login.php:54)
- ✔ part-a → part-b: An account removed or renamed while signed in: header keeps the old name; current_account() returns nothing, the booking form shows an empty name and a submit would insert account_id NULL into a NOT NULL column (signup.php:11,47,56; setup/schema.sql:32), presumably an uncaught error (from the code, not observed)
- ✔ part-a → part-b: Inactive accounts can book (Q-01 bears on booking); no anti-forgery token on the booking and cancel forms (pattern of B-06)
- ✔ part-b → part-a: Booking requires sign-in: require_login, the 'next' return and its open redirect are part-a's; part-b states only that a visitor is sent to sign in and comes back (S-03.01.01).
- ✔ part-b → part-a: Inactive accounts (active = 0) can sign in and therefore book (S-03.01.01); the flag itself is part-a's.
- ✔ part-b → part-a: Session lost while the booking form is open (S-03.01.13, B-07): part-a recorded the same chain in R-101 and may have a bug for it; fold at merge.
- ✔ part-b → part-a: (inferred) An account deleted while signed in: booking page shows an empty name and submitting fails with a server error (account_id NULL). Session-to-account handling is part-a's.
- ✔ part-b → part-a: Session cookie without SameSite/HttpOnly makes B-16 (booking CSRF) possible; cookie attributes are part-a's.
- ✔ part-b → part-c: Page titles 'Seminars - <site_name>', 'Sign up - <site_name>', 'Cancel - <site_name>', header, footer and layout on index/signup/cancel.
- ✔ part-b → part-c: Database unavailable ('Database not available. Please try again later.') and uncaught query errors (500, empty body) on the three pages; waiting-list 500 (B-12) is one instance.
- ✔ part-b → part-c: Settings and configuration read by part-b: timezone (drives 'today' and the closing instant), mail_from, waitlist_enabled, site_url, signup_close_hour; their storage and change are part-c's.
- ✔ part-b → part-c: Meaning carried by colour: 'Full' red bold, .ok green / .error red message boxes (style.css:12-14); the words carry the meaning, colours add none.
- ✔ part-b → part-c: Administration by database: seminars (title, date format YYYY-MM-DD, free-text start time, capacity) are added by SQL; malformed seminar_date makes the seminar always closed (inferred).
- ✔ part-b → part-c: No security headers on the three pages (R-001 item 1).
- ✔ part-c → part-a: Lockout limits (config) and clearing a lock: rule and its bugs are part-a's; README 'clears by itself' recorded here as D-01, may duplicate a part-a item
- ✔ part-c → part-a: Inactive flag never read (S-04.02.06): bug/question belongs to part-a
- ✔ part-c → part-a: Account email case and duplicate addresses (S-04.02.03): sign-in comparison is part-a's
- ✔ part-c → part-a: Forgotten-password line on the sign-in page uses contact_email (S-04.01.02)
- ✔ part-c → part-a: Cookie flags and missing CSRF tokens: B-20 covers headers/cookie; CSRF on sign-in/out is part-a's
- ✔ part-c → part-b: Closing hour is config here (S-04.01.08); the closing rule, README line 74 and DST are part-b's
- ✔ part-c → part-b: site_url builds the cancel link (S-04.01.06); double slash and the mail content are part-b's
- ✔ part-c → part-b: mail_from sender (S-04.01.03); mail content and mail failure are part-b's
- ✔ part-c → part-b: waitlist_enabled=1 crashes booking (S-04.01.05, D-03); the crash bug and capacity off-by-one are part-b's
- ✔ part-c → part-b: Time zone decides 'today' for the list and the closing instant (S-04.01.04); those rules are part-b's
- ✔ part-c → part-b: Dietary note never shown or mailed; bookings visible only in the database (S-04.02.07); cancel by anyone with no record of who (S-04.03.05)
- ✔ part-c → part-b: CSRF on booking and cancel forms: B-20 covers headers/cookie only
