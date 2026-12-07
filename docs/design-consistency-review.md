# Consistency review of the system design

Reviewer: consistency subagent (wrote none of the design). Branch `design/system-design` of
`sem-1-app-workspace/build-1`.
Files read: `docs/system-design.md`, `docs/decisions/DR-01..DR-13`, `requirements/requirements.md`,
`docs/quality-requirements.md`, the section headings of `docs/domain-briefing.md`, and `docs/requirements.html` (only to
map question ids to issue numbers).
Scope: consistency only, not merit. No legacy source was opened.

Checked and found consistent (no finding):
- All required headings are present (§1-§15).
- Every QR-01..QR-24 has a row in the statement table in §16. QR-23 is the exception, see C3.
- Every statement A1-A35 states a kind of check.
- The figures cited from records agree with the records: DR-01 token size, DR-05 1 440 s and argon2 parameters, DR-06 5 s,
  DR-07 timeouts and the 30 s health cache, and DR-10 30/15/15 with the E2E 1 000.
- Every "Read first" reference names an existing briefing section and glossary term.
- The Q-to-issue numbers in §15 (Q-01 #3 … Q-15 #17) match `docs/requirements.html`. Issues #133-#140 could not be
  checked locally and are not verified.
- The 74 stories match §2.

---

## Findings

### C1. A18 is missing from the commitment list
- **Location:** system-design §17, against §16 A18.
- **Inconsistency:** §16 marks "**A18 [commitment] Every response carries the security headers**". §17 lists
  "Secrets: A15, A16, A17, A19". A18 is not in any category of §17.
- **Fix:** add A18 to §17, under Secrets or Access.

### C2. A2's timing promise contradicts A3 (and DR-05's summary)
- **Location:** A2, A3 and A4; DR-05 Summary.
- **Inconsistency:**
  - A2 says "the time taken does not depend on whether the email exists". DR-05 says "every failure takes the same
    time".
  - A3 says that while an account is locked, "attempts are refused without the password being checked".
  - So a locked existing account answers without hashing, while an unknown email goes through the dummy hash. The time
    then does depend on whether the email exists. A4 has the same effect: a blocked address skips verification.
- **Fix:** do one of these:
  - scope A2's timing clause to "unlocked, unblocked" attempts;
  - or require a dummy verification on the locked and blocked paths too, and align DR-05.

### C3. QR-23 has no statement that answers it
- **Location:** §16 table "QR-23 | A25 (E2E of section 7)"; A25; §7.
- **Inconsistency:** A25 covers wording, fields, steps and outcomes. It says nothing about stylesheet or image requests
  not failing. That rule exists only in §7's prose, which is not a numbered statement.
- **Fix:** add a statement, for example "Every stylesheet and image request a page makes succeeds; one stylesheet, no
  images". Map QR-23 to it.

### C4. Sign-out protection: DR-11's summary contradicts A8 and DR-11's own Appendix C
- **Location:** DR-11 Summary; A8; DR-11 Appendix C; design §6.1 `GET /logout.php`.
- **Inconsistency:**
  - DR-11 Summary: "`/logout.php` signs out only when the browser reports the request as **same-site** or user-typed".
  - A8 and DR-11 Appendix C: it signs out when `Sec-Fetch-Site` is `same-origin` or `none`, and does **not** sign out
    when it is `same-site`.
- **Fix:** change DR-11's summary to "same-origin or typed". The summary may be corrected before approval.

### C5. QR-24 promises more than A8 delivers for sign-out
- **Location:** QR-24; A8; DR-11 Summary ("residual risk, listed").
- **Inconsistency:**
  - QR-24: "A page on another site cannot make a signed-in member's browser … sign in or **sign out**."
  - A8 and §12: a browser that sends no fetch metadata can still be signed out cross-site, which is a stated residual
    risk.
  - QR-24 neither states nor tests this exception.
- **Fix:** add the residual case to QR-24's text and test, or say in §16 that A8 meets QR-24 only partly.

### C6. B-10 is classed `unobservable-fix`, but it was observed on legacy's pages
- **Location:**
  - design §10 ("The B-10 fix is an `unobservable-fix` (#137)") and §15;
  - DR-06 Summary and Appendix C X1;
  - QR-09;
  - S-03.01.12 AC2.
- **Inconsistency:**
  - The rules allow `unobservable-fix` only where "legacy's pages cannot show it".
  - QR-09 says "two sign-ins of one account submitting at once created two bookings and two mails (R-150)".
  - S-03.01.12 AC2 is marked "(observed)".
  - DR-06 C X1 admits "R-150 showed it once".
  - So the defect is observable. The obstacle is that it is flaky to pin, which is not what the kind requires.
- **Fix:** do one of these:
  - class it `legacy-bug` with a pin (for example, a two-context spec);
  - or keep it as an open question (#137) and stop stating the kind as settled in §10 and DR-06's summary.

### C7. Difference kinds are not stated, or do not fit, for several changes the statements make
- **Location:** A7, A18, A22, A29; QR-07; §8; §10; §14.
- **Inconsistency:** the design says which bugs are *kept* (§14). It never says which are *fixed*, or under which
  allowed kind. Several changes have no kind, or a kind that does not obviously fit the rules:
  - **A7 against S-01.01.11 (B-01, B-02):**
    - The open redirect fix has no kind.
    - S-01.01.11 AC4 says an empty destination redirects to an empty address, and a list-valued `next` redirects to
      "Array".
    - A7 sends both to the list. These are not defects that lose, corrupt or expose data, or block a task, so as written
      they are regressions.
    - DR-04 Appendix C C3 says "legacy's array quirks of `next` are handled where they are observable (S-01.01.11)",
      which contradicts A7.
  - **A22 against S-04.03.02 AC3 (B-19, QR-07 "fix"):**
    - Status 500 replaces 200, and partial writes are rolled back.
    - The design names no kind. §10 says only "the difference in status … is listed".
    - A `legacy-bug` needs a legacy pin, but §10 says legacy failures cannot be caused from its pages, while R-200
      observed them.
  - **A18 "no header naming server software" (B-20, S-04.03.04 AC4):** the floor covers CSP, framing and sniffing only.
    Removing the version banner needs a `legacy-bug` justification (it exposes data) or must be listed as a regression.
  - **A8 for sign-in and sign-out (B-06, low):** QR-24 calls this a "fix". The case for lose/corrupt/expose/block is made
    only for booking (B-16), not for sign-in or sign-out.
  - **A29 "no header value carries a line break":** this is a behaviour change for SQL-inserted titles and names, with no
    kind.
- **Fix:** add a §14 sub-list "Fixed, with kind" (bug id, kind, legacy pin or code citation). Where no allowed kind fits,
  make A7, DR-04 C3 and the other statements consistent with keeping legacy's behaviour.

### C8. The envelope-sender change has no allowed kind
- **Location:** §6.2, §10 ("the envelope sender difference is listed (#139)"); DR-07 Summary and Appendix C X3;
  S-03.02.05 AC4.
- **Inconsistency:** S-03.02.05 AC4 says legacy's envelope sender is the web server's account. DR-07 makes it the
  configured sender, or `<>` when the sender is empty. That is not a floor item, not a defect fix, and not one-side-only.
  Under the rules it is a regression, but the documents call it only "listed".
- **Fix:** state it as a regression with a recommendation (or as `one-side-only` if that is argued) in §10 and DR-07.

### C9. QR-02's "fix of its unit" goes beyond the defect
- **Location:** QR-02; A13; S-03.01.07 AC2 (B-14).
- **Inconsistency:**
  - The defect is a cut that splits a character (it corrupts data).
  - A13 changes the unit from 200 bytes to 200 characters. Non-ASCII notes that legacy would cut cleanly now keep more
    text (for example, 150 × "é": legacy keeps 100 characters, the new application keeps 150).
  - That part of the change is not covered by the `legacy-bug` fix.
- **Fix:** do one of these:
  - restate A13 as "at most 200 bytes, never splitting a character";
  - or list the unit change separately with its own kind or recommendation.

### C10. Test-only routes: A15 and A16 disagree on who may switch them on
- **Location:** A15; A16.
- **Inconsistency:**
  - A15: "values that weaken a protection (… test routes) are set only in the E2E **and local** configurations".
  - A16: "**Only the E2E configurations** switch them on".
- **Fix:** use one wording in both statements (for example, "E2E configurations, including the local E2E run").

### C11. DR-07's summary and decision do not carry the A24 rule they now govern
- **Location:** DR-07 Decision and Summary ("Authentication: used when credentials are configured"); Appendix C
  "Spike S3"; A24; §6.3 `SMTP_REQUIRE_TLS` default `false`.
- **Inconsistency:**
  - A24 and DR-07 Appendix C: configured credentials imply TLS required, and refusal unless the relay authenticates.
  - DR-07's summary still describes authentication as optional and TLS-required as a separate setting.
  - A reader of the summary, which is what the operator approves, gets the weaker rule.
- **Fix:** add the credentials ⇒ TLS required and authentication required rule to DR-07's summary before approval.

### C12. DR-09's decision fixes the closing hour at 17; A26 makes it configurable
- **Location:** DR-09 Decision ("plus 17 elapsed hours") and Summary; A26 ("plus the configured closing hour"); §6.3
  `SIGNUP_CLOSE_HOUR`; S-04.01.08.
- **Inconsistency:** the record fixes the figure that the design and S-04.01.08 make configurable.
- **Fix:** DR-09 decision: "plus the configured closing hour (17 as shipped)".

### C13. Most decision-record summaries are longer than 10 lines
- **Location:** the Summary section of each record (non-blank source lines counted).
- **Inconsistency:** the rule allows at most 10 lines. The counts are:

  | Record | Lines |
  |---|---|
  | DR-01 | 11 |
  | DR-02 | 14 |
  | DR-03 | 16 |
  | DR-05 | 16 |
  | DR-06 | 15 |
  | DR-07 | 13 |
  | DR-08 | 14 |
  | DR-09 | 17 |
  | DR-10 | 17 |
  | DR-11 | 16 |
  | DR-12 | 13 |
  | DR-13 | 14 |

  Only DR-04 (10) complies.
- **Fix:** shorten each summary to at most 10 lines; nested bullet lists are the main cause.

### C14. The session-secret length is a figure set nowhere but repeated twice
- **Location:** §6.3 ("at least 32 characters"); A15 ("shorter than 32 characters").
- **Inconsistency:**
  - The design says figures are "set once in a decision record and cited, not repeated".
  - No chosen decision sets 32. It appears only in DR-05's rejected alternative c and in DR-04's attack.
  - §15 also repeats DR-05's figure as "24 idle minutes".
- **Fix:** set 32 in DR-05's decision and have A15 cite DR-05. Have §15 cite DR-05 as well.

### C15. A31 ("SQL only in repository modules") contradicts the scripts and records
- **Location:** A31; §4 ("one repository module per table"); DR-03 Summary ("four repository modules: accounts,
  seminars, bookings, settings"); DR-12 Appendix C ("one SQL script" for sample data); §5 (migrations are `.sql` files);
  §4 `http/` health check.
- **Inconsistency:**
  - Migrations, the sample-data SQL script and the health query all issue SQL outside the repository modules.
  - §4 says one module per table, which means six tables. DR-03 says four modules.
- **Fix:**
  - Have A31 exempt migrations and scripts, or route them through `db/`.
  - Make §4 and DR-03 agree on the module count; the session and limiter tables are owned by libraries.

### C16. `ALLOW_SAMPLE_DATA` is missing from the configuration table
- **Location:** §5 (sample-data "refuses to run unless `ALLOW_SAMPLE_DATA=yes`"); §6.3 (it "documents every variable");
  A34.
- **Inconsistency:** the variable is used but is not in §6.3's table. A34 says only the configuration module reads the
  environment, but the script's guard reads it.
- **Fix:** add `ALLOW_SAMPLE_DATA` (default unset) to §6.3, and say which module reads it.

### C17. How a cancel request presents its token is left open (S-03.03.06)
- **Location:** §6.1 ("`POST /cancel.php` (token in the form body)"; the number-reading rule "cookie, else form, else
  address"); A11 ("the value it presents"); DR-01 Appendix C ("S-03.03.06 reading rules … new behaviour is 'not
  found'"); S-03.03.06 AC2 and AC3.
- **Inconsistency:**
  - S-03.03.06 says confirming works with the number "from the address alone", and that a cookie `id` takes precedence.
  - The design does not say whether a token in the address alone (POST with no body), or a token in a cookie `id`, is
    honoured.
  - DR-01 implies the cookie path gives "not found". §6.1's general reading rule implies the cookie is read first.
- **Fix:** state in §6.1 and A11 which sources the token is read from, and in which order. List each source that is
  dropped under B-08.

### C18. The booking-submission redirect may contradict S-03.01.01
- **Location:** A1 ("A submission is not processed, and the redirect carries no destination"); S-03.01.01 AC1 and AC2;
  S-01.03.03; DR-02 Appendix C (B-07).
- **Inconsistency:**
  - S-03.01.01 says that anyone who "opens or submits any booking page" is sent to sign in, and returns "to the booking
    page they asked for (same address, including the seminar number in the address)".
  - A1 drops the destination for every submission, including a POST whose address carries `?id=`.
  - Legacy's seminar is lost only because its form posts without `?id=`. Whether its redirect carries `next=/signup.php`
    is not stated in either document, and the sign-in address a spec sees would differ.
- **Fix:** do one of these:
  - have A1 say "the destination is the address submitted to, as legacy builds it";
  - or list the difference.

### C19. A deleted seminar's booking is not covered by A11
- **Location:** A11; S-03.03.03 AC4 ("A booking whose seminar no longer exists is treated as not found"); DR-03 (no
  foreign keys).
- **Inconsistency:**
  - A11 gives not-found only for a value that "matches no active booking".
  - With no foreign keys, a booking whose seminar was deleted is still active and matches.
  - So A11 as written would show it, against S-03.03.03 AC4.
- **Fix:** add to A11: "or whose seminar no longer exists".

### C20. QR-08's "nothing else is kept" contradicts the session and limiter tables
- **Location:** QR-08 ("Nothing else is kept beyond the records the pages create"); §5 `session` and `sign_in_limits`;
  DR-10 (key `signin:ip:<client address>`).
- **Inconsistency:** the new application keeps client addresses in `sign_in_limits` and session rows in PostgreSQL. A19
  and QR-08 make no allowance for them.
- **Fix:** amend QR-08 to name the session and limiter rows and how long each is kept, or state it in A19.

### C21. DR-11's Referrer-Policy commitment is absent from the design
- **Location:** DR-11 Summary ("The cancel page is sent with `Referrer-Policy: no-referrer`"); A18; §8 headers row.
- **Inconsistency:** DR-11 is listed as a commitment in §17, but neither A18 nor §8 mentions this header, so nothing
  holds it.
- **Fix:** add it to A18 (or A11) and to §8, or drop it from DR-11.

### C22. A25's wording about headings disagrees with S-04.03.03
- **Location:** A25 ("headings and titles of the form `<page> - <site name>`"); S-04.03.03; QR-12.
- **Inconsistency:**
  - Only titles take that form. Headings are, for example, "Upcoming seminars" and "Sign in".
  - QR-12's "one main heading per page" is not in A25.
- **Fix:** A25 should say "titles of the form `<page> - <site name>`; one main heading per page with legacy's wording".

### C23. The §17 data commitment names a rule DR-03 does not state
- **Location:** §17 ("DR-03's rule that bookings **and accounts** are never deleted by the application"); DR-03; A12.
- **Inconsistency:** DR-03 states only that there are no foreign keys. A12 covers bookings only. No statement or record
  says the application never deletes accounts.
- **Fix:** have §17 cite only what DR-03 says, or add accounts to A12.

---

Total: 23 findings.

---

## Resolution (main session, commit 58fb952)

All 23 findings are adopted; none is rejected.

| Finding | What was done |
|---|---|
| C1 | A18 added to §17, under "Secrets and exposure". |
| C2 | A2 now requires one password verification on every failure of an address that is not blocked, including locked accounts. A3 was aligned with it, and so was DR-05's summary. |
| C3 | New statement A30 (stylesheets and images load), mapped to QR-23. The builder's choices are renumbered A31-A36. |
| C4, C5 | Sign-out is not protected. A cross-site sign-out loses, corrupts or exposes nothing, so the defects rule keeps it. QR-24, A8, DR-11, §6.1, §8 and §12 were changed to match, and the residual-risk row was removed. |
| C6 | The class of B-10 is left open in §10, §14, §15 and DR-06 (#137). |
| C7 | §14 gains a "Fixed, with kind" table. A7 now keeps legacy's handling of an empty destination and of a destination sent as a list, allows relative destinations, and fixes only off-site and control-character destinations. The kinds for A18, A22 and A29 are stated. |
| C8 | The envelope sender is listed as a regression with a recommendation (§10, §14, DR-07). |
| C9 | QR-02 and A13: at most 200 bytes, cut back to the last whole character. |
| C10 | A15 and A16 now use one wording: "the E2E configurations". |
| C11 | DR-07's decision and summary now carry the credentials-imply-TLS-and-authentication rule. |
| C12 | DR-09's decision: "the configured closing hour (17 as shipped)". |
| C13 | Every record summary is at most 6 lines. |
| C14 | 32 is set in DR-05. A15, §6.3 and §15 cite DR-05. |
| C15 | A32 exempts migrations and scripts, and health uses a repository function. §4 and DR-03 both say four modules. |
| C16 | `ALLOW_SAMPLE_DATA` added to §6.3, read by the configuration module. |
| C17 | A11 and §6.1: the token is read from cookie `id`, else the form, else the address. Leading digits are dropped as part of B-08 (DR-01, Appendix C). |
| C18 | A1: the destination is the requested address, as legacy builds it. Checked in legacy's code (`includes/common.php`, `require_login`; the form posts to `signup.php` with no id). |
| C19 | A11: not found when the booking's seminar no longer exists. |
| C20 | QR-08 and A19 name the session rows and the per-address counts, and how long each is kept. |
| C21 | A11 and §8: the cancel page sends no referrer. |
| C22 | A25: titles take the form `<page> - <site name>`, with one main heading per page in legacy's wording. |
| C23 | §17 cites only what DR-03 states. A12 covers accounts and seminars as well. |

## Round 1 revision (after the operator's review)

A subagent that wrote none of the revision checked it against itself, the decision records, the requirements, the
quality requirements and spike S4's results. 20 findings; each handled in the revision commit:

| # | Finding | Handled |
|---|---|---|
| 1 | 6.4 still named `apps/server/...` | path corrected |
| 2 | S1 row and result read as current for DR-02 | marked superseded by React Router and S4 |
| 3 | DR-13 cited only S1 | cites S1 and S4 |
| 4 | status line said "not yet reviewed" | updated |
| 5 | A31 and DR-02 claimed nothing depends on hydration | qualified: only a reload of a form's result differs; specs reload after load |
| 6 | DR-02 named "current major" untested | React Router 8; S4 follow-up checked 8.5 |
| 7 | root middleware needs a flag in 7.x | moot under 8 (on by default); cross-site check moved to Express anyway |
| 8 | A21 mechanism unproven, no risk | S4 follow-up proved the error hook + root middleware; risk added |
| 9 | DR-04 omitted the database-unavailable answer | it now sits in React Router, not Express; section 4 says so |
| 10 | DR-02 said "file routes" | "a route table" |
| 11 | "calls one domain function" untrue | "calls domain functions, holds no rule or data access" |
| 12 | loader data could leak more than the page shows | added to A19 |
| 13 | A1 destination of a data request | the page's own address |
| 14 | slash redirect's `Location` | A17: in-application redirects name a path only |
| 15 | A18 false under the development server | exception named |
| 16 | S-03.01.02 changes unlisted; `/seminars` gave 404 | listed in section 14; `/seminars` and `/seminars/` redirect to the list |
| 17 | reload difference incomplete | every booking result, sign-in keeps `next`, story ids added |
| 18 | DR-02 claimed (a) keeps reload untested | "would keep (not tested in S1)" |
| 19 | DR-02 commitment held by a builder's statement | A31 and A37 are commitments |
| 20 | change log and review log incomplete | both completed |
