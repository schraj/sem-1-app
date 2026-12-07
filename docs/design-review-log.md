# Design review log

One entry per round of the operator's review of the design pull request, with his comments quoted in full, and what
was changed.

## Round 1: changes requested (2026-12-07T05:41:42Z)

Review by `schraj` on PR #141, state "Changes requested", review body empty. Five inline comments, quoted in full:

1. On `docs/decisions/DR-02-application-shape.md`:
   > Let's use react router.  Still, domain logic should be separated from page logic so domain logic can be reused across pages.

   Changed: DR-02 now chooses alternative c, React Router framework mode, rendered on the server and hydrated, with
   every form and link a whole-page request. Domain logic sits in server-only domain functions that pages call and
   cannot import into the browser (design section 4 "Boundaries", new statement A37). Spike S4 (`spike/react-router`)
   was built to check it. One cost was found and is listed as an operator-directed difference (design section 14):
   once a page has hydrated, reloading a form's result sends a GET instead of the form again. React Router 8 is
   used (the spike's follow-up found it behaves the same as 7.18). Statements A1, A8, A17, A18, A19, A25, A31 and A36
   were revised, A37 was added, and A31 and A37 became commitments (section 17). Sections 1-4, 6.1, 6.4, 8-10 and
   12-15 were updated.

2. On `docs/decisions/DR-04-server-framework.md`:
   > if we use react router, as I specified in the other comment, does this need to change?

   Answer: the decision stays (Express 5). React Router's own server adapter is for Express, so Express is its host.
   Express keeps what is the same for every request: headers and the script nonce, the slash redirect, the request
   log, the session, static files, health and test routes. It also keeps the cross-site check, ahead of React Router's own
   origin check, which answers in plain text before any page code (spike S4); a refusal is therefore a plain-text
   403. Routing moves to React Router, and the database-unavailable sentence is produced by React Router's error hook
   and root middleware. DR-04's decision and summary were revised to say this.

3. On `docs/decisions/DR-03-data-access.md`:
   > Kysely doesn't require a codegen step: you can write the schema type by hand.  Please correct that reason but then we can keep this decision.

   Changed: the reason for rejecting Kysely now says its schema types are written by hand, the same work as
   hand-written row types, and that the alternative as written had used optional code generation. The decision is
   unchanged.

4. On `docs/system-design.md`:
   > don't keep the legacy .php in the urls

   Changed: DR-11 now chooses alternative b, new addresses with no `.php`: `/`, `/sign-in`, `/sign-out`,
   `/seminars/<number>`, `/bookings`, `/cancel?token=`. Legacy's addresses answer "not found". The mailed cancel link
   is `<site address>/cancel?token=…` (DR-01, section 6.2, A11). Legacy's cookie `id` and its form-over-address
   precedence for the seminar number no longer apply (S-03.01.02 AC4, AC5). The reading of `next` and of the seminar number stays as
   legacy's. The new addresses are listed as an operator-directed difference for the owner decisions.

5. On `docs/decisions/DR-01-cancel-link.md`:
   > why is there a settings table instead of just adding those to the config file?  Just a question.

   Answered in the thread; no change. Legacy keeps these five values in a `settings` table, and the stories
   S-04.01.01-03 and S-04.02.04 have acceptance criteria that an administrator's change by SQL shows on the next page
   or mail without a restart. A configuration file is read at start, so those criteria could not be met (DR-08,
   attack finding b1). QR-19 also expects a reference-data script that fills the table.

Before the revision was pushed, a subagent that wrote none of it checked it for consistency (20 findings, all
handled in the same commit).

Also during round 1, the operator commented "agreed" on the assumption items #133, #138, #139 and #140. They are recorded as confirmed in section 15 of the design and closed.

## Round 2: approved (2026-12-07T06:44:03Z)

Review by `schraj` on PR #141, state "Approved", review body empty, no inline comments and no other comment on the
pull request. The approval is newer than the last commit that changes `docs/system-design.md` or `docs/decisions/`
(`d759679`, 2026-12-07T06:40:57Z) and than the head commit `648071b` (06:41:13Z). This entry is added after the
approval, as the brief directs, and changes neither the design nor a decision record.

## Answers round: the owner's decisions (2026-12-07T17:07:47Z)

Not a design review: the operator answered the owner decisions (`docs/owner-decisions.md`) on issue #197
(https://github.com/schraj/sem-1-app/issues/197#issuecomment-7489817736). Recorded here because items 1, 4, 5, 7 and 8
change the approved design. Quoted in full:

> My answers to the ten. Items 11 to 33: no answer; keep the assumption you built.
>
> 1. **Design changes after approval (#183):** accepted, all twelve, and DR-14.
> 2. **Reload and envelope sender (#160, D-17, D-19):** count both as `approved-change`. I do not want legacy's reload back.
> 3. **Lost confirmation mail (#184, #190, B-11):** change the wording of the page when sending fails, so it does not say a confirmation was sent. No other way to cancel in this build.
> 4. **Old `.php` addresses (#196, D-16):** yes, permanent redirects from the three page addresses (list, sign-in, booking page). Old cancel links: leave as they are.
> 5. **Shared sign-in allowance (#182, DR-10):** change it. Limit by address and account together, so one person cannot close sign-in for everyone behind an address.
> 6. **Account lock (#4, #5, #6):** clear the count of wrong passwords when the lock ends. No lock notice: a locked account keeps the same message as a wrong password. Nothing further on #6 beyond what item 5 does.
> 7. **Capacity (#27, B-09):** fix it. A seminar refuses bookings once its capacity is reached.
> 8. **Sign-in and the database (#181):** fix it, with item 5: check the password with no connection held.
> 9. **Merge gates (#185, #186, #187, #189):** yes to the three gate fixes. No branch protection in this run; I will set it for later runs.
> 10. **Administration pages and dietary needs (#17, #12):** leave as built. No administration pages and no bookings page in this build.
>
> I have finished.

What follows from it for the design:

- Item 1 accepts entries 1 to 12 of `docs/design-changes.md` and DR-14. DR-14's status line and the design's status
  line say so (entry 18).
- Items 2, 3, 4, 5, 6 and 7 are built through the answers round's pull requests, each with its design-change entry
  (13 to 17) classed by the reviewer, and new decision records DR-15 (redirects from legacy's addresses, replacing
  DR-11 in part) and DR-16 (the sign-in key and where the password is checked, replacing DR-10 in part). Both new
  records are marked "not reviewed by the operator".
- Item 9 is the gate pull request; item 10 and items 11 to 33 keep what is built.
