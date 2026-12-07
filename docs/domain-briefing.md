# Domain briefing: Staff Development Seminars

True at: legacy commit `cd6344d` of `schraj/seminars-legacy`, observed on the running legacy application on
2026-12-07. For the operator, to read **with legacy open** (`http://localhost:8480/`, mail catcher
`http://localhost:8481/`) before reviewing the design. Story ids (`S-…`) and suspected legacy bugs (`B-…`) are issues
in this repository; `docs/requirements.html` shows them all.

## 1. Who and what

### People

| Role | Who it is | How a person comes to hold it |
|---|---|---|
| **Member of staff** | Someone with an account who has signed in. They see the list, book places and receive the confirmation mail. | An administrator adds a row to the `accounts` table; there is no self-registration ("Accounts are set up by us", legacy README). Signing in with that email address and password makes them a member of staff for the session. An account marked inactive still signs in (S-01.01.07, Q-01). |
| **Visitor** | Anyone who has not signed in. They can see the list and the sign-in page, and **anyone who holds a cancel link** (or guesses its number) can open and cancel that booking (S-03.03.01, B-08). | Nobody grants it: it is everyone, including a member of staff who has not signed in yet. |
| **Administrator** | The maintainer who looks after the server. There are no administration pages: seminars, accounts and the five site settings are added or changed directly in the database (S-04.02.01–07). | Access to the server and its database file. |

The application itself also acts: it sends one mail, the booking confirmation (S-03.02.01).

### Things in the system

```mermaid
erDiagram
    ACCOUNT ||--o{ BOOKING : "books"
    SEMINAR ||--o{ BOOKING : "has"
    SETTING {
        text name
        text value
    }
    ACCOUNT {
        text email
        text password
        text name
        int  failed_logins
        int  active
    }
    SEMINAR {
        date seminar_date
        text start_time
        text title
        text room
        int  capacity
        text description
    }
    BOOKING {
        text name
        text dietary
        time created_at
        time cancelled_at
    }
```

- **Account.** One member of staff: email address (how they sign in), password, name (shown in the header and the
  mail), department (never shown), and a count of wrong passwords that drives the 15-minute lock (S-01.01.04). There is
  an `active` flag that nothing reads.
- **Seminar.** One session on one day: title, date, start time (free text such as `10:00`), room, number of places
  (capacity) and an optional description. There is no end time and no organiser. Seminars are added by the
  administrator.
- **Booking** (the legacy code calls it a *signup*). One member's place on one seminar, with an optional dietary note
  (up to 200 characters, never shown anywhere afterwards; S-03.01.07). It keeps a copy of the member's name as it was
  when they booked. Cancelling stamps it with the time; it is never deleted.
- **Setting.** Five named values the administrator can change without touching the files: the site name (top of every
  page and every page title), the contact address (footer and sign-in help), the sender of the mail, the time zone
  every date is worked out in (Europe/London), and a waiting-list switch that does nothing useful (S-04.01.05, D-03).

### Life of each record

**Booking.**

1. *Active*: created when a member presses "Sign up" on an open seminar, as long as they have no active booking on it
   and the seminar has not exceeded its places (S-03.01.08, S-03.01.09). It takes one place from the list's count, and
   a confirmation mail goes to the member with a link to cancel.
2. *Cancelled*: anyone opening the link and pressing "Yes, cancel my place" cancels it, at any time, even after the
   seminar has happened (S-03.03.02, S-03.03.04). The place is free again at once. The record stays, with the time of
   cancelling. There is no way back: booking again makes a new booking with a new link (S-03.03.05).

**Seminar.**

1. *Open*: listed, and bookable until 17:00 on the day before (S-03.01.05).
2. *Closed*: from 17:00 the day before. Still listed, still with a "Sign up" link that leads to "Sign-up for this
   seminar has closed." (S-02.01.05, Q-07).
3. *Past*: from the day after its date it is no longer listed; its page can still be reached by number and says it is
   closed.
   *Full* is not a state of its own: the list says "Full" when the active bookings reach the capacity, but one more
   booking is still accepted (S-02.01.04, B-09).

**Account.**

1. *Usable*: signs in with the right password.
2. *Locked*: after the fifth wrong password in a row, for 15 minutes; even the right password is refused with the same
   message as a wrong one (S-01.01.04). When the 15 minutes pass the count is not reset, so one more wrong password
   locks it again (S-01.01.05, D-01). A successful sign-in resets the count. An administrator can clear it in the
   database (S-04.02.05).

## 2. Walkthroughs

### Getting ready

The walkthroughs use their own accounts and seminars, which the parity tests never touch. They are created by
**`docs/briefing/walkthrough-data-legacy.sh`**, which inserts them into the legacy database the way the legacy
README says an administrator adds accounts and seminars. Everything it creates starts with `sem-1-walk`.

1. Restore the legacy sample data: in your clone of `schraj/seminars-legacy-env`, run `sh scripts/reset.sh`.
2. Create the walkthrough data: `WALK_PASSWORD=<the password> sh docs/briefing/walkthrough-data-legacy.sh`.
   The sign-ins (two accounts, one password) are in the uncommitted file
   **`/Volumes/Jeremy SSD/arm-workspaces/sem-1-runlog/walkthrough-signins.txt`**:
   - *member*: `sem-1-walk-member@example.org` (shown as "sem-1-walk Alex Moreno")
   - *colleague*: `sem-1-walk-colleague@example.org` (shown as "sem-1-walk Sam Lee"), who already holds the one place
     on "sem-1-walk Small Group Coaching".
Run every command in this briefing from the root of your clone of `schraj/sem-1-app` (the paths
   `docs/briefing/…` are relative to it).
3. Do the walkthroughs in this order (member, visitor, administrator) in one browser, after a fresh reset; the booking
   numbers mentioned below assume that.

The screenshots were taken on 2026-12-07; your dates will be different, because the sample seminars are dated
relative to the day of the reset.

### Walkthrough A: member of staff (about 10 minutes)

| # | Page | What to do | What should appear | Story |
|---|---|---|---|---|
| A1 | List (`http://localhost:8480/`) | Open it without signing in. | Heading "Upcoming seminars"; a table with columns Date, Time, Seminar, Room, Places and a "Sign up" link on every row. Today's seminar is listed first. Seminars on the same day are in title order, not time order (on 14 December in the screenshot, 15:00 before 13:30; S-02.01.02). "sem-1-walk Writing for the Web" shows "12 left"; "sem-1-walk Small Group Coaching" shows "Full". Top right: "Sign in". Footer: "Questions about a seminar? Contact staffdev@example.org". | S-02.01.01, S-02.01.03, S-02.01.04 |

![A1](briefing/img/legacy-01-list-signed-out.png)

| # | Page | What to do | What should appear | Story |
|---|---|---|---|---|
| A2 | List → Sign in | Click "Sign up" on the row "sem-1-walk Writing for the Web". | You are sent to the sign-in page (heading "Sign in", fields "Email address" and "Password", button "Sign in", and the line "Forgotten your password? Please email staffdev@example.org."). | S-03.01.01, S-01.03.02, S-01.01.10 |

![A2](briefing/img/legacy-02-sign-in-asked.png)

| # | Page | What to do | What should appear | Story |
|---|---|---|---|---|
| A3 | Sign in | Enter the member's email address and a wrong password; press "Sign in". | "Sorry, that email address and password do not match our records." The email address stays filled in. The same message appears for an unknown address. | S-01.01.02 |

![A3](briefing/img/legacy-03-sign-in-failed.png)

| # | Page | What to do | What should appear | Story |
|---|---|---|---|---|
| A4 | Sign in → Booking page | Enter the right password; press "Sign in". | You arrive on the booking page of the seminar you chose (not the list). Top right: "Signed in as sem-1-walk Alex Moreno \| Sign out". The page shows the title as heading; the date in full and the time and room ("Thursday 17 December 2026 at 10:00, Walkthrough Room A" in the screenshot); the description on two lines; "Name: sem-1-walk Alex Moreno"; a box "Dietary needs (optional)"; a "Sign up" button; and "Sign-up closes at 17:00 the day before." | S-01.01.03, S-01.03.01, S-03.01.03, S-03.01.04 |

![A4](briefing/img/legacy-04-booking-form.png)

| # | Page | What to do | What should appear | Story |
|---|---|---|---|---|
| A5 | Booking page | Type `sem-1-walk vegetarian` in the dietary box; press "Sign up". | "Thank you, your place is booked. A confirmation has been sent to sem-1-walk-member@example.org." and a link "Back to the list". The form is gone. | S-03.01.11 |

![A5](briefing/img/legacy-05-booked.png)

| # | Page | What to do | What should appear | Story |
|---|---|---|---|---|
| A6 | List | Click "Back to the list". | "sem-1-walk Writing for the Web" now shows "11 left". The list does not say that you have a place. | S-02.01.04 |

![A6](briefing/img/legacy-06-list-signed-in.png)

| # | Page | What to do | What should appear | Story |
|---|---|---|---|---|
| A7 | Booking page | Click "Sign up" on the same seminar again and press "Sign up" (leave the dietary box empty). | The form is shown again with "You already have a place on this seminar." Nothing else changes. | S-03.01.08 |

![A7](briefing/img/legacy-07-already-booked.png)

| # | Page | What to do | What should appear | Story |
|---|---|---|---|---|
| A8 | Mail catcher (`http://localhost:8481/`) | Open it. | One message to `sem-1-walk-member@example.org`, from "Staff Development", subject "Your place at: sem-1-walk Writing for the Web". | S-03.02.01 |

![A8](briefing/img/legacy-08-mail-catcher.png)

| # | Page | What to do | What should appear | Story |
|---|---|---|---|---|
| A9 | The mail | Open the message. | Plain text: "Dear sem-1-walk Alex Moreno," … "Your place is booked:", then the title, the date and time, the room, then "If you can no longer come, please cancel so that someone else can have the place:" and a link like `http://localhost:8480//cancel.php?id=14` (note the double slash and the plain booking number), then "Staff Development". The dietary note is not in the mail. | S-03.02.02, S-03.02.03, S-03.02.05 |

![A9](briefing/img/legacy-09-mail.png)

| # | Page | What to do | What should appear | Story |
|---|---|---|---|---|
| A10 | Cancel page | Copy the link from the mail into the browser. | Heading "Cancel a place"; "Cancel the place for **sem-1-walk Alex Moreno** at **sem-1-walk Writing for the Web** on <date in full> at 10:00?"; a button "Yes, cancel my place"; a link "Back to the list". | S-03.03.01 |

![A10](briefing/img/legacy-10-cancel-confirm.png)

| # | Page | What to do | What should appear | Story |
|---|---|---|---|---|
| A11 | Cancel page | Press "Yes, cancel my place". | "Your place at sem-1-walk Writing for the Web has been cancelled. Thank you for letting us know." No mail is sent. | S-03.03.02 |

![A11](briefing/img/legacy-11-cancelled.png)

| # | Page | What to do | What should appear | Story |
|---|---|---|---|---|
| A12 | Cancel page | Open the same link again. | "This booking could not be found, or it has already been cancelled." (one message for both cases). | S-03.03.03 |

![A12](briefing/img/legacy-12-cancel-again.png)

| # | Page | What to do | What should appear | Story |
|---|---|---|---|---|
| A13 | List | Click "Back to the list". | "sem-1-walk Writing for the Web" is back to "12 left". | S-02.01.04 |

![A13](briefing/img/legacy-13-list-after-cancel.png)

| # | Page | What to do | What should appear | Story |
|---|---|---|---|---|
| A14 | Booking page of a full seminar | Click "Sign up" on "sem-1-walk Small Group Coaching" (shown as "Full"). | The booking form, exactly as for an open seminar: the page does not say it is full. | S-02.01.05, S-03.01.04 |

![A14](briefing/img/legacy-14-full-seminar-form.png)

| # | Page | What to do | What should appear | Story |
|---|---|---|---|---|
| A15 | Booking page | Press "Sign up". | **The booking is accepted**: "Thank you, your place is booked…", and a second confirmation mail is sent. Legacy refuses only when the active bookings already *exceed* the places, so a seminar shown as Full takes one more booking; the next person would get "Sorry, this seminar is full." (seen with seeded data, R-004). | S-03.01.09, B-09 |

![A15](briefing/img/legacy-15-full-seminar-booked.png)

| # | Page | What to do | What should appear | Story |
|---|---|---|---|---|
| A16 | Booking page of today's seminar | Click "Back to the list", then click "Sign up" on the seminar dated today ("Introduction to Research Data Management"). | Title, date line and description, then "Sign-up for this seminar has closed." and "Back to the list"; no form. Booking closes at 17:00 the day before. | S-03.01.05 |

![A16](briefing/img/legacy-16-closed.png)

| # | Page | What to do | What should appear | Story |
|---|---|---|---|---|
| A17 | Any page → List | Click "Sign out" (top right). | You are on the list; top right says "Sign in" again. No message. | S-01.02.01 |

![A17](briefing/img/legacy-17-signed-out.png)

### Walkthrough B: visitor (about 5 minutes)

What someone who has not signed in can do, as far as it touches what a member submits.

| # | Page | What to do | What should appear | Story |
|---|---|---|---|---|
| B1 | List | Open `http://localhost:8480/` without signing in. | The same list a member sees, including the places left; the visitor can see that "sem-1-walk Small Group Coaching" is taken. | S-02.01.01 |

![B1](briefing/img/legacy-20-visitor-list.png)

| # | Page | What to do | What should appear | Story |
|---|---|---|---|---|
| B2 | Sign-in page | Open `http://localhost:8480/login.php`. | The sign-in form and "Forgotten your password? Please email staffdev@example.org." There is no way to register or reset a password. | S-01.01.09, S-01.01.10 |

![B2](briefing/img/legacy-18-visitor-sign-in-help.png)

| # | Page | What to do | What should appear | Story |
|---|---|---|---|---|
| B3 | Someone else's booking | Take the cancel link from A9 and change the number at the end to `13`, the colleague's booking after a fresh reset (`http://localhost:8480//cancel.php?id=13`); it is one less than your own booking's number in A9. Do **not** press the button. | "Cancel the place for **sem-1-walk Sam Lee** at **sem-1-walk Small Group Coaching** on …?" with the cancel button. Anyone can read, and cancel, any booking by trying numbers. The new application fixes this (B-08); the briefing shows it so you can judge the fix. | S-03.03.01, B-08 |

![B3](briefing/img/legacy-19-visitor-other-booking.png)

### Walkthrough C: administrator (about 5 minutes)

There are no administration pages. The administrator works on the database file, as the legacy README describes.
`docs/briefing/legacy-sql.sh "<SQL>"` runs one statement inside the local legacy container and prints the rows.

| # | Where | What to do | What should appear | Story |
|---|---|---|---|---|
| C1 | Database | `sh docs/briefing/legacy-sql.sh "SELECT g.id, g.name, g.dietary, g.cancelled_at IS NOT NULL FROM signups g JOIN seminars s ON s.id = g.seminar_id WHERE s.title LIKE 'sem-1-walk%' ORDER BY g.id"` | One line per booking on the walkthrough seminars: Sam Lee's ("sem-1-walk no fish"), Alex Moreno's cancelled one with "sem-1-walk vegetarian" and a `1` for cancelled, and Alex's booking on the full seminar. This is the only place the dietary notes can be read. | S-04.02.07, S-03.01.07 |
| C2 | Database, then list | `sh docs/briefing/legacy-sql.sh "INSERT INTO seminars (title, description, seminar_date, start_time, room, capacity) VALUES ('sem-1-walk Added by the Administrator', '', date('now', '+20 days'), '09:00', 'Walkthrough Room C', 5)"`, then reload the list. | "1 row(s) changed"; the seminar appears on the list with "5 left". | S-04.02.01 |
| C3 | Sign in (colleague) | Sign in as the colleague with a wrong password five times, then with the right one. | The right password gets the same "do not match" message: the account is locked for 15 minutes. | S-01.01.04 |
| C4 | Database, then sign in | `sh docs/briefing/legacy-sql.sh "UPDATE accounts SET failed_logins = 0 WHERE email = 'sem-1-walk-colleague@example.org'"`, then sign in as the colleague with the right password; then sign out. | "1 row(s) changed"; the colleague is signed in ("Signed in as sem-1-walk Sam Lee"). | S-04.02.05 |
| C5 | Database, then sign in | `sh docs/briefing/legacy-sql.sh "UPDATE accounts SET active = 0 WHERE email = 'sem-1-walk-colleague@example.org'"`, then sign in as the colleague. | The colleague still signs in: the inactive flag has no effect. | S-04.02.06, S-01.01.07, Q-01 |

When you have finished, `sh scripts/reset.sh` in the legacy environment removes everything the walkthroughs created.

## 3. Glossary

| Term | Meaning | Seen at |
|---|---|---|
| Seminar | One session on one day, with a title, date, start time, room and number of places. | A1 |
| Booking (legacy code: *signup*) | One member's place on one seminar. "Sign up" in the pages means *book*. | A5 |
| Places / capacity | How many people a seminar is meant to take; the list shows the places left. | A1, A6 |
| Full | The list's word when the active bookings have reached the capacity. One more booking is still accepted. | A1, A15 |
| Active booking | A booking that has not been cancelled; only these count against the places and against "one place per person". | A7, A13 |
| Closing time | 17:00 on the day before the seminar (Europe/London); from then the booking page says sign-up has closed. On the two days a year when the clocks change, legacy actually closes at 18:00 or 16:00 (S-03.01.06). | A16 |
| Dietary note | The optional text a member enters when booking; kept, never shown, readable only in the database. | A5, C1 |
| Confirmation mail | The one mail the application sends, when a booking is made. | A8–A9 |
| Cancel link | The address in the mail that opens the booking's cancel page. In legacy it is the booking's plain number. | A9–A10, B3 |
| Lock (lockout) | After five wrong passwords in a row, the account refuses every sign-in for 15 minutes. | C3 |
| `next` | The page a visitor is returned to after signing in (the booking page they asked for). | A2–A4 |
| Settings | Five values in the database the administrator can change: site name, contact address, mail sender, time zone, waiting-list switch. | footer of every page |
| Time zone | Europe/London: "today", the closing time and every date shown are worked out in it. | A1, A16 |
| Parity | Running the same end-to-end tests on legacy and on the new application and comparing the results. | — |
| Approved change / legacy bug | The kinds of listed difference between the two applications (`docs/differences.md`). | B3 |

## 4. What this briefing cannot tell you

The code and the screens show *what* the application does, not *why* the organization works this way. These questions
stay open; each is an issue (`req:question`) with the assumption the build proceeds on, which is to keep the legacy
behaviour unless it loses, corrupts or exposes data or blocks a task.

- Should inactive accounts be refused at sign-in? (Q-01)
- After a lock ends, should the count of wrong passwords start again? Should a locked person be told? Should attempts
  also be limited by where they come from? (Q-02, Q-03, Q-04)
- How long should a sign-in last? (Q-06)
- Should the list offer "Sign up" only on seminars that can still be booked, and order a day's seminars by time? (Q-07,
  Q-08)
- Is a waiting list wanted? (Q-09)
- Who should see the dietary notes, and is 200 characters the right limit? (Q-10)
- Should a booking for a past seminar still be cancellable? Should anyone be told of a cancellation? (Q-11, Q-12)
- How should the cancel link be protected: a link that cannot be guessed, or signing in? (Q-13)
- How is a live copy given its settings without the sample people? Should administration stay in the database? Is a
  record of who did what needed? (Q-14, Q-15, Q-16)
- Why "Full" seminars take one more booking: a deliberate allowance for no-shows, or a slip? (B-09; kept as legacy has
  it unless the owner decides otherwise.)

## 5. How this briefing was checked

A subagent that had seen neither legacy nor its code ran each walkthrough from this text alone and reported every step
where it got stuck or saw something different. The result and the corrections are recorded in
`docs/briefing/walkthrough-check.md`.
