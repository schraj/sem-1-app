# What the owner should decide

One ranked list. The first ten are marked **worth your time**: each changes what a member of staff meets, or what
protects the service, and each has an answer the build cannot give for you. The rest are listed so nothing is lost;
each states the assumption the build kept, so leaving it unanswered is safe.

Each entry gives three things:

- **Question:** the decision, in one sentence.
- **Built:** what the application does now.
- **Other answer:** what the other answer would cost.

Costs are estimates made by the builder, not measurements.

Sources:

- the open `question` item (#160);
- the business questions `req:question` Q-01 to Q-16 (#3 to #18), all bearing on the build scope;
- the legacy bugs kept under the defects rule (`docs/system-design.md` section 14);
- the regression differences D-16 to D-20 (`docs/differences.md`);
- the closing-review findings that were not fixed (#181 to #192), including the `inherited` ones.

There are no `design-change` items and no `disputed` findings.

Answer on the `answers-round` issue or on each item. An item you do not answer stays open, with the assumption shown
here.

**True at:** the list, `main` at `19533f1` (after the fix round's merges, #193 and #194); the answers, the commit
that last changed this file.

## The owner's answers (#197, 2026-12-07T17:07:47Z)

The operator answered the ten marked items on #197
(https://github.com/schraj/sem-1-app/issues/197#issuecomment-7489817736): "Items 11 to 33: no answer; keep the
assumption you built." Each answer and what was done with it:

| # | Answer, quoted | Done |
|---|---|---|
| 1 | "accepted, all twelve, and DR-14." | Status lines updated (`docs/design-changes.md` entry 18); #183 closed. |
| 2 | "count both as `approved-change`. I do not want legacy's reload back." | D-17 and D-19 are `approved-change`; their pins moved into the suite with `@new-only` partners and approved exceptions; `e2e/pending/` is empty. PR #200 (`c2f4b30`); #160 closed. |
| 3 | "change the wording of the page when sending fails, so it does not say a confirmation was sent. No other way to cancel in this build." | When the relay does not take the mail, the page says "Thank you, your place is booked. The confirmation could not be sent to <email>."; success keeps legacy's wording (A23, D-21). PR #199 (`1b7621c`); #184, #190 closed. |
| 4 | "yes, permanent redirects from the three page addresses (list, sign-in, booking page). Old cancel links: leave as they are." | `/index.php`, `/login.php` and `/signup.php` answer 301 to the new addresses; `/cancel.php` and legacy's other files still answer "not found" (DR-15, A38, D-16 now `approved-change`). PR #201 (`1876fde`); #196 closed. |
| 5 | "change it. Limit by address and account together, so one person cannot close sign-in for everyone behind an address." | The allowance counts failures per client address and account address together (DR-16 replaces DR-10's key; A4, D-03). Classed `weaker` by the reviewer; the cost is in DR-16. PR #204 (`aa75bb4`); #182 closed. |
| 6 | "clear the count of wrong passwords when the lock ends. No lock notice: a locked account keeps the same message as a wrong password. Nothing further on #6 beyond what item 5 does." | The count starts again once the lock period has passed (A3, D-22); no lock notice (#5 kept); nothing more on #6. PR #204 (`aa75bb4`); #4, #5, #6 closed. |
| 7 | "fix it. A seminar refuses bookings once its capacity is reached." | A booking is refused with the full message once active bookings reach the capacity (A10, D-23). PR #203 (`9f2d485`); #27 closed. |
| 8 | "fix it, with item 5: check the password with no connection held." | The password is verified with no connection held, then applied under the row lock in a short transaction (DR-16, A3). PR #204 (`aa75bb4`); #181 closed. |
| 9 | "yes to the three gate fixes. No branch protection in this run; I will set it for later runs." | The class check reads the reviewer's own review and the cited pull request's commits (#186); a pending test fails the comparison unless a reviewer-approved allow-list names it (#187); approvals must be in this repository (#191 item 18). No branch protection. Gate PR #202 (`97fdc5a`) and the empty allow-list #205 (`667972c`); #185, #186, #187, #189 closed. |
| 10 | "leave as built. No administration pages and no bookings page in this build." | Kept as built; #17 and #12 stay open as backlog. |

## Worth your time

### 1. Approve the design changes made after your approval (#183)

- **Question:** Do you accept the twelve changes to the approved design and the new decision record DR-14?
- **Built:**
  - After your approving review on PR #141, the design changed twelve times. Each change is logged in
    `docs/design-changes.md`, quoting what you approved and what is built.
  - The statements touched are A1, A2, A4, A7, A8, A13, A16, A18, A19 and A21, plus DR-14.
  - The builders' reviewer classed each one `same` or `stronger`; none is `weaker`. The second reviewer was
    unavailable.
  - DR-14 (no test-only routes; it replaces DR-12's routes) is marked "not reviewed by the operator".
- **Other answer:** For any change you reject, the approved text is restored in code. Most changes are small (about an
  hour each). DR-14 is larger: undoing it brings back test-only routes behind a switch, about half a day.

### 2. How to count the reload and envelope-sender differences (#160, D-17, D-19)

- **Question:** Should D-17 (reloading a result page sends a GET, not the form again) and D-19 (the mail's envelope
  sender is the configured sender) count as `approved-change`, since you directed or agreed to both?
- **Built:**
  - Both differences are built as you directed (React Router on PR #141; #139).
  - Their two legacy pins stay in `e2e/pending/`, outside the comparison.
  - The stories' criteria they pin count as "not preserved" in `docs/parity-final.md`.
- **Other answer:**
  - If you answer "approved-change": two exception entries, the specs move into the suite, and the stories can count
    as preserved. About an hour, with one parity-full run.
  - If you want legacy's reload instead (the form sent again on reload): the booking, cancel and sign-in results would
    move off React Router's redirect-after-post pattern (DR-02). That is a new decision record and about a day.

### 3. A lost confirmation mail leaves a booking nobody can cancel (#184, #190, B-11)

- **Question:** When the mail relay fails, should the member be told, and be given another way to cancel?
- **Built:**
  - This is legacy's behaviour, kept (A23, QR-15).
  - The booking stands and the page still says "A confirmation has been sent to …".
  - The failure is logged.
  - The cancel link exists only in that mail; only the token's hash is stored (DR-01), so the link cannot be sent
    again.
- **Other answer:** The cheapest change is to word the page differently when sending fails, about two hours. A way to
  cancel without the mail is a new feature: a "my bookings" page, or re-sending from the booking page, which needs the
  token kept or re-issued. About a day, with tests and a `legacy-bug` entry.

### 4. Old addresses stop working (D-16, #196)

- **Question:** Should the old `.php` addresses redirect to the new ones?
- **Built:**
  - The new addresses have no `.php`, as you directed on PR #141 (DR-11).
  - `/login.php`, `/index.php`, `/signup.php?id=…` and `/cancel.php?id=…` answer "not found". Bookmarks to the old
    addresses therefore break.
  - Cancel links in mails sent by legacy cannot work in any case: they carry a booking number, and the new links carry
    a token (D-07, Q-13).
- **Other answer:**
  - Permanent redirects from the three page addresses (list, sign-in, booking page): about two hours, and a new
    `approved-change`.
  - Old cancel links could at most lead to a page that explains they no longer work.

### 5. One office address shares one sign-in allowance (#182, DR-10)

- **Question:** Is it acceptable that 30 failed sign-ins from one network address block sign-in from that address for
  15 minutes, even for the right password?
- **Built:**
  - The floor asks that sign-in limit repeated attempts. DR-10 added a per-address limit (D-03) on top of legacy's
    per-account lock.
  - Staff behind one office address, or behind a proxy when `TRUST_PROXY` is not set, share the allowance. One person
    or script can then close sign-in for everyone.
- **Other answer:** Key the limit on address and account together, or let a right password through a blocked address.
  This is a new decision record replacing DR-10's key: about half a day with tests.

### 6. Anyone can keep a member locked out (Q-02 #4, Q-03 #5, Q-04 #6; #192 item 11; D-01)

- **Question:** Should the account lock clear its count when it ends? Should a locked person be told so? Should
  someone who only knows a member's address be unable to keep that account locked?
- **Built:**
  - This is legacy's rule, kept (A3). Five wrong passwords lock the account for 15 minutes.
  - Only a successful sign-in clears the count, so after a lock one wrong password locks the account again.
  - A locked account gets the same message as a wrong password, even with the right password.
- **Other answer:** Clearing the count when the lock ends is about an hour. It changes one parity result, a new
  `legacy-bug`. A lock notice is a new message (same cost), but it tells an attacker the account exists.

### 7. A seminar takes one booking more than its capacity (B-09; #192 item 13)

- **Question:** Should a seminar refuse bookings once its capacity is reached?
- **Built:** This is legacy's off-by-one, kept on purpose (A10). A seminar shown as "Full" still accepts one more
  booking, so capacity + 1 places are taken. The rewrite makes this exact under simultaneous bookings.
- **Other answer:** A one-line change and its tests, about an hour. It is a `legacy-bug` difference with a legacy
  pin, and a design-change entry for A10, a commitment. Rooms and catering sized to capacity would then not be overbooked.

### 8. Sign-in can tie up the database (#181)

- **Question:** Should password checking be moved out of the database transaction, so that a burst of sign-in attempts
  cannot make the list and bookings answer "Database not available"?
- **Built:**
  - The password hash is checked while the account row is locked, holding one of ten database connections.
  - Thirty parallel attempts on one account (the per-address allowance) can hold all ten for several seconds.
  - Nothing a member does normally comes near this.
- **Other answer:** Check the password with no connection held, then apply the count in a short locked transaction.
  This changes how a commitment (A3) is enforced, so it needs a design-change entry: about half a day with a
  concurrency test.

### 9. Make the merge gates mechanisms, not conventions (#185, #186, #187, #189; #191 item 18)

- **Question:** Will you set branch protection on `main`, and should the builders harden the four gates the
  adversarial review got past?
- **Built:**
  - No branch protection (the brief).
  - Merging is checked by `ci/merge-check.mjs`, run by hand.
  - A pull request runs its own copy of the workflow.
  - The design-change check accepts a class written by the entry's author.
  - A spec moved to `e2e/pending/` drops out of the comparison.
  - An approval address in the exceptions file may name any repository.
  - User-visible wording is guarded by the parity specs; on the new side alone it is guarded only by review.
- **Other answer:**
  - Branch protection requiring `backend`, `frontend`, `e2e`, `evidence-gate` and `parity`, with code owners on
    `.github/`, `ci/`, `e2e/` and `test/`: your settings, about fifteen minutes.
  - The three gate fixes: about two and a half hours of gate pull requests, each with its reviewer.

### 10. Administration in the database, and dietary needs nobody reads (Q-15 #17, Q-10 #12)

- **Question:** Should there be administration pages (seminars, accounts, settings, who has booked), and should
  someone see the dietary needs members enter?
- **Built:**
  - As legacy: administrators work in the database with SQL; the README gives the commands.
  - The dietary note is stored with the booking, cut to 200 bytes without splitting a character (D-12), and shown to
    nobody.
- **Other answer:** Administration pages are a second role with access rules, pages and tests: several days, and a new
  epic. A read-only "who has booked, with dietary needs" page for organisers alone is about a day, but it still needs
  the second role.

## The rest, ranked

Each of these keeps legacy's behaviour, or a choice already confirmed, unless noted.

| # | Question | Built | Other answer would cost |
|---|---|---|---|
| 11 | Should accounts marked inactive be refused at sign-in? (Q-01 #3; #192 item 12) | Inactive accounts sign in and book, as legacy (S-01.01.07). | About two hours: a check, a message, tests; a `legacy-bug` difference. |
| 12 | Should the confirmation mail carry Date and MIME-Version headers, and an encoded subject? (#192 item 07; B-22, B-17) | Legacy's four headers, sent raw (A29, DR-07). The headers received from both applications are the same. A strict relay may reject it or mark it as spam. | About two hours to let the mail library build the headers: a design-change entry and a mail-form difference. |
| 13 | Is the unguessable token in the cancel link, with no sign-in, the right fix for "anyone can cancel any booking"? (Q-13 #15) | Token in the link, no sign-in (DR-01, D-07). | Requiring sign-in as the owner: a new decision record, about a day; members then sign in to cancel. |
| 14 | Should there be a waiting list? (Q-09 #11; B-12; #192 item 14) | None. The setting keeps legacy's outcome: switched on, a booking on a full seminar fails with the error page (A10). | Dropping the setting so a full seminar always says "full": about an hour. A real waiting list is a new feature, several days. |
| 15 | Should a database outage answer with an error status? (#192 item 15) | One sentence with status 200, as legacy (A21). `/health` answers 503. | About an hour, a `legacy-bug` difference and a design-change entry for A21 (a commitment). Monitoring that watches page status would then see the outage. |
| 16 | How long should a sign-in last? (Q-06 #8) | 24 minutes idle, and it ends when the browser closes (DR-05). | Changing the figure is a configuration change plus a test, under an hour. |
| 17 | Should a first visit without a cookie create a stored session? (#192 item 08) | Yes, as legacy (A6). Each such visit writes a row that lives 24 minutes; nothing limits the rate. | Only creating a session when one is needed: about two hours. It changes A6. |
| 18 | Should signing out refuse a request from another site? (#192 item 10; B-06 for sign-out) | Sign-out is a plain link any site can trigger, as legacy (D-06 keeps it). | A form button with the cross-site check: about an hour, a `legacy-bug` difference. |
| 19 | Are the five sample settings the live values? (Q-14 #16) | The reference-data script creates the five settings with legacy's values, and no accounts. | Supplying live values at install: an hour of script and README. |
| 20 | Should a past seminar's booking still be cancellable? (Q-11 #13) | Yes, at any time, as legacy. | A refusal with a new message: about an hour. |
| 21 | Should anyone be told when a place is cancelled? (Q-12 #14) | No mail, as legacy. | A cancellation mail: about half a day, with its wording. |
| 22 | Should the list hide "Sign up" for seminars that are closed or full? (Q-07 #9) | Every listed seminar has the link, as legacy. | About two hours, and changes to the list's parity results. |
| 23 | Should same-day seminars be ordered by start time? (Q-08 #10) | Date, then title, as legacy. The start time is free text. | Start time becomes a real time (a migration), about half a day. |
| 24 | Should the name shown follow changes to the account? (Q-05 #7) | The name as at sign-in, as legacy. | Reading it on each page: about an hour. |
| 25 | Is a record of who did what needed? (Q-16 #18) | No activity log, as legacy; operational errors go to the server's output. | An activity log with retention: about a day, and a personal-data decision. |
| 26 | Should a booking sent after the sign-in has ended return to its seminar? (B-07) | It returns to the list, as legacy (S-01.03.03). | About an hour, a `legacy-bug` difference. |
| 27 | Should booking close at 17:00 on the day before a clock change? (B-13; D-02) | Legacy's 18:00 or 16:00 on those days, kept. Held by unit tests; legacy cannot show it. | About an hour. |
| 28 | Should the cancel link lose its double slash? (B-15) | Kept: the configured site address ends in `/`, as legacy ships it. | Configuration only: set the site address without the slash. |
| 29 | Should the dietary note survive a refusal? (B-18) | It is discarded when the form is shown again, as legacy. | About an hour. |
| 30 | Should the administrator's SQL stay as it is now? (D-18) | Dates, timestamps and empty text, as you agreed on #138. | Nothing to do unless you want legacy's column forms back (days). |
| 31 | Should database error text shown with debug on stay escaped? (D-20) | Escaped (React's default). | Not recommended. |
| 32 | Should the proxy-range check be smaller? (#191 item 17) | About 45 lines refusing a `TRUST_PROXY` list that together trusts every address; asked for by the reviewer for A4 and A15. | Removing it weakens two commitments: a `weaker` design change for you to accept. |
| 33 | Four stories can only be tested on the new side (#191 item 19) | S-03.01.06, S-03.01.12, S-03.02.04 and S-03.03.04 are held by unit and integration tests; legacy cannot show them from its pages (`e2e/COVERAGE.md`). | None: this is a limit of the comparison, recorded in `docs/parity-final.md`. |

Not for decision:

- The process files (#191 item 16) are removed at handover, as planned (stage 14.5).
- The findings addressed in the fix round (#180, #188, #191 item 09) are awaiting the reviewers' re-check.
