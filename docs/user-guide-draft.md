# User guide (draft): Staff Development Seminars

**True at:** the application at `main` `c2ebb1e`, walked through on 2026-12-07 on a local copy (production build,
its own database and mail catcher). The legacy screenshots are the briefing's (`docs/domain-briefing.md`, legacy
commit `cd6344d`, taken on 2026-12-07); the new ones were taken on the new application with the same walkthrough
data, so dates and numbers match.

## Unlisted differences

**None found.** Every step of the member of staff's walkthrough (A1 to A17) could be done on the new application,
and every way it differed from legacy has an entry in `docs/differences.md`. The visitor's walkthrough (B1 to B3) was
also run, for its three screenshots; it shows no unlisted difference either.

## What the application is

Staff Development Seminars is the organisation's list of staff development seminars. A **member of staff** (anyone
with an account; accounts are set up by an administrator) signs in, books a place on a seminar, gets a confirmation
mail with a link to cancel, and cancels from that link. A **visitor** (anyone not signed in) sees the list and the
sign-in page. The **administrator** keeps accounts, seminars and the site settings in the database (README,
"Administration"); there are no administration pages, as in legacy.

This draft follows the briefing's Walkthrough A (member of staff) step by step and says, for each step, whether the
new application does the **same** as legacy or something **different**, and which entry of `docs/differences.md`
explains a difference.

Two differences apply to every page and are said here once, not at each step:

- **The look (D-01).** One plain stylesheet (Pico CSS, its default light theme) instead of legacy's colours and
  layout. Where legacy used colour (the red "Full", red error boxes, green confirmations) the words already say it.
  A step is marked *different* only for a difference beyond the look.
- **The addresses (D-16).** Addresses have no `.php`: the list is `/`, sign-in `/sign-in`, a seminar's booking page
  `/seminars/<number>`, a booking's result `/bookings`, the cancel page `/cancel?token=…`. Legacy's bookmarks of the
  list, the sign-in page and a booking page are redirected permanently to the new addresses. A step is marked
  *different* for an address only when the address is what the step shows (the cancel link in the mail).

## Getting the walkthrough data

The walkthrough uses legacy's sample seminars (as the legacy walkthrough does after a reset) and its own accounts and
seminars, all named `sem-1-walk…`. On a **test copy** of the new application (never a live one: the sample data
replaces every account, seminar and booking), from the root of the repository, with the configuration of the README
("Run it locally"):

```sh
npm run migrate
npm run sample-data                                            # legacy's sample people and seminars, dated from today
WALK_PASSWORD=<choose one> sh docs/briefing/walkthrough-data-new.sh
```

`docs/briefing/walkthrough-data-new.sh` does what an administrator of the new application does (README,
"Administration"): it inserts the two accounts, the two seminars (10 and 12 days from today, in Europe/London) and the
colleague's booking on the one-place seminar with SQL, then sets each account's password with
`npm run set-password`. It creates:

- *member*: `sem-1-walk-member@example.org` (shown as "sem-1-walk Alex Moreno");
- *colleague*: `sem-1-walk-colleague@example.org` (shown as "sem-1-walk Sam Lee"), who already holds the one place on
  "sem-1-walk Small Group Coaching";
- "sem-1-walk Writing for the Web" (12 places) and "sem-1-walk Small Group Coaching" (1 place).

The password is not stored in the repository. The briefing's walkthrough sign-ins are kept in the uncommitted file it
names; this run used the same password on the new application.

Run the steps in order, in one browser, on freshly loaded data. Below, `<site>` is the application's address
(`SITE_URL`; `http://localhost:3000` with the local configuration) and the mail catcher is the local Mailpit
(`http://localhost:58025` with `compose.dev.yml`).

## Walkthrough A: member of staff

### A1. The list, not signed in: same

- **Page:** the list, `<site>/`.
- **Do:** open it without signing in.
- **Appears:** heading "Upcoming seminars"; a table with columns Date, Time, Seminar, Room, Places and a "Sign up"
  link on every row; today's seminar first; on 14 December, "Copyright for Teaching" (15:00) before "Ethics in
  Fieldwork" (13:30), in title order as legacy. "sem-1-walk Writing for the Web" shows "12 left",
  "sem-1-walk Small Group Coaching" shows "Full". Top right "Sign in"; footer "Questions about a seminar? Contact
  staffdev@example.org".
- **Stories:** S-02.01.01, S-02.01.03, S-02.01.04.

| Legacy | New |
|---|---|
| ![A1 legacy](briefing/img/legacy-01-list-signed-out.png) | ![A1 new](briefing/img/new-01-list-signed-out.png) |

### A2. Sign up leads to sign-in: same

- **Page:** list, then sign-in.
- **Do:** click "Sign up" on the row "sem-1-walk Writing for the Web".
- **Appears:** the sign-in page: heading "Sign in", fields "Email address" and "Password", button "Sign in", and
  "Forgotten your password? Please email staffdev@example.org.". The address is `/sign-in?next=%2Fseminars%2F9`
  (legacy: `/login.php?next=…`; D-16).
- **Stories:** S-03.01.01, S-01.03.02, S-01.01.10.

| Legacy | New |
|---|---|
| ![A2 legacy](briefing/img/legacy-02-sign-in-asked.png) | ![A2 new](briefing/img/new-02-sign-in-asked.png) |

### A3. A wrong password: same

- **Page:** sign-in.
- **Do:** enter the member's email address and a wrong password; press "Sign in".
- **Appears:** "Sorry, that email address and password do not match our records."; the email address stays filled
  in.
- **Note:** repeated failures from one network address with one email address are also limited (D-03, a floor item);
  one wrong password, as here, is not affected.
- **Stories:** S-01.01.02.

| Legacy | New |
|---|---|
| ![A3 legacy](briefing/img/legacy-03-sign-in-failed.png) | ![A3 new](briefing/img/new-03-sign-in-failed.png) |

### A4. The right password: the booking page: same

- **Page:** sign-in, then the booking page.
- **Do:** enter the right password; press "Sign in".
- **Appears:** the booking page of the seminar chosen in A2 (not the list). Top right "Signed in as sem-1-walk Alex
  Moreno | Sign out". The title as heading; "Thursday 17 December 2026 at 10:00, Walkthrough Room A"; the description
  on two lines; "Name: sem-1-walk Alex Moreno"; the box "Dietary needs (optional)"; the "Sign up" button; "Sign-up
  closes at 17:00 the day before.".
- **Stories:** S-01.01.03, S-01.03.01, S-03.01.03, S-03.01.04.

| Legacy | New |
|---|---|
| ![A4 legacy](briefing/img/legacy-04-booking-form.png) | ![A4 new](briefing/img/new-04-booking-form.png) |

### A5. Booking a place: same

- **Page:** booking page.
- **Do:** type `sem-1-walk vegetarian` in the dietary box; press "Sign up".
- **Appears:** "Thank you, your place is booked. A confirmation has been sent to sem-1-walk-member@example.org." and
  "Back to the list"; the form is gone. (If the mail relay had not taken the mail, the page would say "The
  confirmation could not be sent to …" instead, D-21; it did take it here.)
- **Stories:** S-03.01.11.

| Legacy | New |
|---|---|
| ![A5 legacy](briefing/img/legacy-05-booked.png) | ![A5 new](briefing/img/new-05-booked.png) |

### A6. The list after booking: same

- **Page:** list.
- **Do:** click "Back to the list".
- **Appears:** "sem-1-walk Writing for the Web" shows "11 left". The list does not say that you have a place.
- **Stories:** S-02.01.04.

| Legacy | New |
|---|---|
| ![A6 legacy](briefing/img/legacy-06-list-signed-in.png) | ![A6 new](briefing/img/new-06-list-signed-in.png) |

### A7. Booking the same seminar again: same

- **Page:** booking page.
- **Do:** click "Sign up" on the same seminar again and press "Sign up" with the dietary box empty.
- **Appears:** the form again with "You already have a place on this seminar."; nothing else changes and no second
  mail is sent.
- **Stories:** S-03.01.08.

| Legacy | New |
|---|---|
| ![A7 legacy](briefing/img/legacy-07-already-booked.png) | ![A7 new](briefing/img/new-07-already-booked.png) |

### A8. The mail catcher: same

- **Page:** the mail catcher.
- **Do:** open it.
- **Appears:** one message to `sem-1-walk-member@example.org`, from "Staff Development", subject "Your place at:
  sem-1-walk Writing for the Web".
- **Stories:** S-03.02.01.

| Legacy | New |
|---|---|
| ![A8 legacy](briefing/img/legacy-08-mail-catcher.png) | ![A8 new](briefing/img/new-08-mail-catcher.png) |

### A9. The mail: different (D-07, D-19)

- **Page:** the message.
- **Do:** open it.
- **Appears:** plain text, word for word as legacy: "Dear sem-1-walk Alex Moreno," … "Your place is booked:", the
  title, "Thursday 17 December 2026 at 10:00", the room, "If you can no longer come, please cancel so that someone
  else can have the place:", the link, "Staff Development". The dietary note is not in the mail. The link keeps
  legacy's double slash after the site address.
- **Different:**
  - **The link** is `<site>//cancel?token=<43 random characters>` instead of `<site>//cancel.php?id=14`: the
    booking cannot be found by guessing or changing a number (D-07, a legacy defect fixed; the address itself, D-16).
  - **The envelope sender** (the mail catcher's "Return-Path") is the configured sender, `staffdev@example.org`, so
    the catcher no longer lists a separate Return-Path line; legacy's was the web server's account (D-19).
- **Stories:** S-03.02.02, S-03.02.03, S-03.02.05.

| Legacy | New |
|---|---|
| ![A9 legacy](briefing/img/legacy-09-mail.png) | ![A9 new](briefing/img/new-09-mail.png) |

### A10. Opening the cancel link: same

- **Page:** cancel page.
- **Do:** copy the link from the mail into the browser.
- **Appears:** heading "Cancel a place"; "Cancel the place for **sem-1-walk Alex Moreno** at **sem-1-walk Writing
  for the Web** on Thursday 17 December 2026 at 10:00?"; the button "Yes, cancel my place"; "Back to the list".
- **Note:** the link's double slash is redirected to a single one, so the address bar shows `<site>/cancel?token=…`
  (`docs/system-design.md` 6.1; the new address is D-16).
- **Stories:** S-03.03.01.

| Legacy | New |
|---|---|
| ![A10 legacy](briefing/img/legacy-10-cancel-confirm.png) | ![A10 new](briefing/img/new-10-cancel-confirm.png) |

### A11. Cancelling: same

- **Page:** cancel page.
- **Do:** press "Yes, cancel my place".
- **Appears:** "Your place at sem-1-walk Writing for the Web has been cancelled. Thank you for letting us know." No
  mail is sent.
- **Stories:** S-03.03.02.

| Legacy | New |
|---|---|
| ![A11 legacy](briefing/img/legacy-11-cancelled.png) | ![A11 new](briefing/img/new-11-cancelled.png) |

### A12. The same link again: same

- **Page:** cancel page.
- **Do:** open the same link again.
- **Appears:** "This booking could not be found, or it has already been cancelled." and "Back to the list".
- **Stories:** S-03.03.03.

| Legacy | New |
|---|---|
| ![A12 legacy](briefing/img/legacy-12-cancel-again.png) | ![A12 new](briefing/img/new-12-cancel-again.png) |

### A13. The list after cancelling: same

- **Page:** list.
- **Do:** click "Back to the list".
- **Appears:** "sem-1-walk Writing for the Web" is back to "12 left".
- **Stories:** S-02.01.04.

| Legacy | New |
|---|---|
| ![A13 legacy](briefing/img/legacy-13-list-after-cancel.png) | ![A13 new](briefing/img/new-13-list-after-cancel.png) |

### A14. The booking page of a full seminar: same

- **Page:** booking page.
- **Do:** click "Sign up" on "sem-1-walk Small Group Coaching" (shown as "Full").
- **Appears:** the booking form exactly as for an open seminar; the page does not say it is full.
- **Stories:** S-02.01.05, S-03.01.04.

| Legacy | New |
|---|---|
| ![A14 legacy](briefing/img/legacy-14-full-seminar-form.png) | ![A14 new](briefing/img/new-14-full-seminar-form.png) |

### A15. Booking a full seminar: different (D-23)

- **Page:** booking page.
- **Do:** press "Sign up".
- **Appears:** "Sorry, this seminar is full." and the form again. Nothing is booked and no mail is sent.
- **Different:** legacy accepted this booking ("Thank you, your place is booked…" and a second mail), because it
  refused only when the active bookings already *exceeded* the places. The owner decided that a seminar refuses
  bookings once its capacity is reached (D-23, B-09). The list's "Full" means the same as before.
- **Stories:** S-03.01.09.

| Legacy | New |
|---|---|
| ![A15 legacy](briefing/img/legacy-15-full-seminar-booked.png) | ![A15 new](briefing/img/new-15-full-seminar-booked.png) |

### A16. Today's seminar: closed: same

- **Page:** booking page.
- **Do:** go back to the list, then click "Sign up" on today's seminar, "Introduction to Research Data
  Management". (On legacy the step starts from A15's "Back to the list" on the confirmation; in the new application
  A15 ends on the refusal with the form, which, like every legacy form page, has no such link: go back by the site
  name at the top, which leads to the list on both applications. This follows from D-23.)
- **Appears:** title, "Monday 7 December 2026 at 09:30, Library Seminar Room", the description, "Sign-up for this
  seminar has closed." and "Back to the list"; no form.
- **Stories:** S-03.01.05.

| Legacy | New |
|---|---|
| ![A16 legacy](briefing/img/legacy-16-closed.png) | ![A16 new](briefing/img/new-16-closed.png) |

### A17. Signing out: same

- **Page:** any page, then the list.
- **Do:** click "Sign out" (top right).
- **Appears:** the list; top right says "Sign in" again; no message.
- **Stories:** S-01.02.01.

| Legacy | New |
|---|---|
| ![A17 legacy](briefing/img/legacy-17-signed-out.png) | ![A17 new](briefing/img/new-17-signed-out.png) |

## Walkthrough B: visitor (for its screenshots)

| # | Do | Appears | Same or different |
|---|---|---|---|
| B1 | Open the list without signing in. | The same list a member sees, with the places left; "sem-1-walk Small Group Coaching" shows "Full". | same |
| B2 | Open legacy's sign-in address, `<site>/login.php`. | Redirected (301) to `<site>/sign-in`: the sign-in form and "Forgotten your password? Please email staffdev@example.org."; no way to register or reset a password. | same page, reached by the redirect of D-16 |
| B3 | Try to open someone else's booking by changing the cancel link. | The link holds no number to change: changing one character of the token gives "This booking could not be found, or it has already been cancelled."; legacy's numbered form `<site>/cancel.php?id=13` answers "Not found". Legacy showed the colleague's booking with its cancel button. | different: D-07 (the fix of B-08); the old link, D-16 |

| | Legacy | New |
|---|---|---|
| B1 | ![B1 legacy](briefing/img/legacy-20-visitor-list.png) | ![B1 new](briefing/img/new-20-visitor-list.png) |
| B2 | ![B2 legacy](briefing/img/legacy-18-visitor-sign-in-help.png) | ![B2 new](briefing/img/new-18-visitor-sign-in-help.png) |
| B3 | ![B3 legacy](briefing/img/legacy-19-visitor-other-booking.png) | ![B3 new](briefing/img/new-19-visitor-other-booking.png) |

Walkthrough C (the administrator) is done in the database on both applications; its SQL for the new application is
in the README ("Administration"), and how it differs from legacy's is D-18.

## Summary

| Step | Result | Difference |
|---|---|---|
| A1 to A8 | same | — |
| A9 | different | D-07 (the cancel link is a token), D-19 (envelope sender) |
| A10 to A14 | same | — |
| A15 | different | D-23 (a full seminar refuses the booking) |
| A16, A17 | same | — |
| B1, B2 | same | B2 reached by the redirect of D-16 |
| B3 | different | D-07, D-16 |

Every page: the new look (D-01) and the new addresses (D-16). Not seen in this walkthrough, and listed in
`docs/differences.md`: the reload of a result page (D-17), the page when the mail could not be sent (D-21), the
sign-in allowance by address and account (D-03) and the lock count starting again after a lock (D-22).

Each step was performed with a browser (Chromium, every host other than the application's and the mail catcher's
blocked); no stylesheet or image request failed on any page.
