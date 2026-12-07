# Design attack: merged findings

**This review had one reviewer:** the second reviewer (GPT-6.2 Astra) was unavailable because of a Codex usage limit
(`docs/second-reviewer-log.md`; Astra's file, `design-attack-astra.md`, marked unavailable, is in
the knowledge base's `process-archive/app-main-9715217/docs/`).

Sources:
- `design-attack-claude.md` (in the knowledge base's `process-archive/app-main-9715217/docs/`): the reviewer, a
  subagent on the session's model that wrote none of the design.
  Attacked commit `b6a2568`.
- Astra's prompt would have been the reviewer's prompt without the parts that need the legacy source. Those are the
  paragraph that allows reading the legacy source and the knowledge base, and the instruction to mark findings that
  rest on it. Findings F2, F3, F10, F11, F17 and F19 rest on the legacy source.

Before both attacks, a consistency review by a subagent that wrote none of the design found 23 inconsistencies, all
fixed (`docs/design-consistency-review.md`).

What was done: `adopted` means the design was changed (commit in the design pull request); `rejected` and `deferred`
give the reason.

| Id | Source | Severity | Finding (short) | Action | What was done, and why |
|---|---|---|---|---|---|
| F1 | reviewer | high | Sign-in limits are check-then-act; a concurrent burst passes both | adopted | A3: attempts on one account are decided one at a time. A4: the allowance is taken before verification and returned on success. DR-10 summary updated. |
| F2 | reviewer | high | B-14 cannot be pinned on legacy (the note is never shown) | adopted | B-14 reclassed `unobservable-fix` (section 14), citing the cut in legacy's booking page. |
| F3 | reviewer | medium | Matching email without regard to case and taking the lowest id picks a different account than legacy | adopted | A2: an exact match is preferred; matching without regard to case is used only when there is none. |
| F4 | reviewer | medium | A7 misses a destination starting with two backslashes | adopted | A7 is restated positively: one `/` not followed by `/` or `\`, or a relative path with no `\`, no scheme and no `:` before the first `/`. |
| F5 | reviewer | medium | A8 does not say what `Origin` is compared with, nor what happens with `null`, with no header, or on refusal | adopted | A8: compared with the configured site origin; `null` is refused; with neither header the request is accepted; refusal gives 403 and the A22 page; the origin is logged at start and the README warns. |
| F6 | reviewer | medium | Keying IPv6 by full address lets one client rotate past the limit | adopted | A4: IPv6 clients are keyed by their /64. |
| F7 | reviewer | medium | `TRUST_PROXY`: unset breaks sign-in behind TLS; `true` voids A4 | adopted | A4 and A15: a hop count or an address list only, and `true` is refused at start. A6: warning at start when the site is https and no proxy is trusted. |
| F8 | reviewer | medium | A shared-address block cannot be seen or cleared | adopted (in part) | A4: a block writes a log line. The README gives the SQL to clear an address. Counting per address-and-email pair was not adopted, because it would weaken QR-14 against spraying unknown emails. |
| F9 | reviewer | medium | Defaults allow mail without authentication, and in clear after STARTTLS is stripped | adopted | A24 and section 6.3: TLS is required by default, turned off only for the local mail catcher. Health is unhealthy, with a warning at start, when the relay offers authentication and none is configured. |
| F10 | reviewer | medium | A29's fix for line breaks rests on a wrong premise; legacy turns control characters in the subject into spaces | adopted | A29: control characters in To and Subject become spaces, as legacy does. The `unobservable-fix` now covers only the sender setting. |
| F11 | reviewer | medium | B-19's only legacy pin belongs to B-21 | adopted | B-19 reclassed `unobservable-fix`. The include-file pin stays under B-21. |
| F12 | reviewer | medium | `unobservable-fix` for B-10 contradicts the class (R-150 showed it) | adopted | #137 is now answer-soon and assigned to the operator. Stage 7 measures a burst pin on legacy: if it shows the defect on each of the three proving runs, B-10 becomes `legacy-bug`; otherwise the counts go to #137. |
| F13 | reviewer | medium | The B-16 pin depends on the browser's cookie default | adopted | Section 14: the booking pin runs in a browser that does not default cookies to `SameSite=Lax` (Firefox). |
| F14 | reviewer | medium | `/favicon.ico` fails, and headless tests do not see it | adopted | A30: one small site icon made for this application, also served at `/favicon.ico`. The test requests it explicitly. DR-13 updated. |
| F15 | reviewer | low | Every cookieless visit writes a session row | rejected | This keeps S-04.03.04 (a cookie on first visit). Rows expire after the idle period and are pruned. The volume is bounded and negligible at this size. |
| F16 | reviewer | low | A cookie named `id` overrides the cancel token | adopted | A11: the token comes from the address to open and from the form to confirm. Cookie precedence is dropped as part of B-08. |
| F17 | reviewer | low | PHP's trim and lower-case differ from JavaScript's | adopted | A2 and A13 name legacy's character sets (PHP `trim` characters, ASCII lower-casing). |
| F18 | reviewer | low | The B-20 banner and cookie flags cannot be pinned as `legacy-bug` | adopted | Section 14: headers are `approved-change`; cookie flags are `unobservable-fix`; the banner is an internal and is not listed. |
| F19 | reviewer | low | The administrator's SQL changes are not listed | adopted | Section 14 and #138 (comment): timestamps, `password_hash`, empty text for `NULL`. Section 5 and A2: an account inserted by SQL fails sign-in until the password script runs. |
| F20 | reviewer | low | A32, A33, A36 and A13 fail the level test | adopted | Restated as behaviour. A13 cites QR-02's figure. A16 and A21 no longer name variables. |
| F21 | reviewer | low | `ALLOW_SAMPLE_DATA` is missing from A15 | adopted | A15 names it; it is never in `.env.example`. |
| F22 | reviewer | low | A11 says the token exists "only in the mail" | adopted | A11: written only into the mail and into the cancel page sent to whoever presents it. |

Counts: 22 findings (0 critical, 2 high, 12 medium, 8 low). Adopted 21 (one of them in part); rejected 1; deferred 0.
Raised by only one reviewer: all 22, because there was one reviewer.
