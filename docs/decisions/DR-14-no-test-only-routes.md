# DR-14: No test-only routes on the new application

Status: accepted by the operator on #197 (2026-12-07T17:07:47Z, https://github.com/schraj/sem-1-app/issues/197#issuecomment-7489817736). Replaces the test-only routes of [DR-12](DR-12-test-data-setup.md); DR-12's
sample-data script stays as DR-12 decided.

## Decision

The new application has no test-only routes and no setting for them. Specs set up data on both applications only
through their pages and the sample data that DR-12's script loads; integration tests reach the states the pages cannot
by writing to their own fresh database.

## Summary

- **Chosen:** DR-12's alternative a for anything beyond the sample data: no `/__test/` routes and no `TEST_ROUTES`
  setting. The sample-data script (DR-12) stays, so specs use the same seeded accounts and seminars on both sides.
- **Why:** when the build was done, no criterion of the build scope needed a route. Each state a route would have made
  (a seminar in the past or without a description, a moved date, a new account, a setting) cannot be set up on legacy
  through its pages either. A spec using a route could therefore run on the new application only, and an integration
  test already holds each of those criteria there (Appendix A).
- **Costs:** those criteria are held by integration tests, not by a browser test on the new application.
- **Rejected:** building DR-12's routes now: code, a setting and tests for routes no spec would use.
- **Revisit if** a criterion needs a state on the new application that neither the pages nor the sample data give,
  and an integration test cannot show it.

## Read first in the briefing

§2 "Getting ready"; §1 "People".

## Appendix A: the evidence (stage 9, commit `b85a6e0`)

The reviewer found in the part review (economy and fidelity 6.1, 1.1) that DR-12's routes had not been built: the
`TEST_ROUTES` setting switched nothing on, and `e2e/COVERAGE.md` named a route for two criteria that integration tests
hold. Before choosing between building the routes and this record, every criterion of the build scope in
`e2e/COVERAGE.md` was read for a state that the pages and the sample data cannot give:

| Criteria that need such a state | Why legacy cannot reach it from its pages | Held on the new application by |
|---|---|---|
| S-02.01.02 AC3 (byte order of titles); S-02.01.06 (no coming seminars) | no page creates or removes a seminar; specs may not change legacy's seminars | integration tests of the list |
| S-03.01.03 AC2 (line breaks, a description of "0") | the same | `test/integration/booking.test.ts`, the booking page tests |
| S-03.01.06 (clock-change days) | no page moves a date or the clock | unit tests of the closing instant |
| S-03.03.04 (cancelling after closing, on the day, after the seminar) | a test's own booking cannot be moved in time; seeded bookings may not be cancelled | `test/integration/cancel.test.ts` |
| S-03.01.10 AC2-AC3, S-04.01.* (settings changed or missing) | no page changes a setting; specs may not | integration tests of each setting |
| S-04.02.* (the administrator's SQL) | SQL, not pages | integration tests |
| S-04.03.11 (an account removed during a sign-in) | SQL, not pages | integration test |

Every other criterion is reached on both applications through the pages and the sample data, which carry a past, a
today's, a full and coming seminars, an inactive account and a cancelled booking. A route would have let a browser test
on the new application repeat what these integration tests show; it would not add a comparison with legacy.

What holds QR-16 and A16 now: every `/__test/` address, read or sent, answers exactly as an unknown address does, with
the old switch in the environment or without it (`test/integration/test-routes.test.ts`); the configuration has no
field for it (`test/unit/config.test.ts`). The spec lint's rule against reading through a test-only route stays as a
guard.

## Change log

- Created in the part review (stage 9), after the operator's approval of the design; logged in
  `docs/design-changes.md`.
- Status line: the operator accepted this record on #197 (https://github.com/schraj/sem-1-app/issues/197#issuecomment-7489817736), item 1 of the owner decisions; the decision and
  summary are unchanged. Logged in `docs/design-changes.md` (entry 18).
