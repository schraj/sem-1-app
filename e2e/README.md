# The parity suite

One Playwright suite, run against legacy and against the new application; the two results are compared test by test
(`ci/merge-reports.py`, then `.agentic/skills/parity-e2e/scripts/parity.py compare`). The specs are the stories'
acceptance criteria (`requirements/requirements.md`), written once; a driver per application does what a person does.

```
e2e/
  targets.json            the two applications: address, mail catcher, driver
  accounts.ts             the seeded sample accounts, and which spec file may use which
  fixtures.ts             `test` with the `driver` fixture, `uniq()`, `accountsFor`, and support.ts; fails a test that reaches another host
  support.ts              what specs share: the seeded seminars, dates as the pages write them, mail and tidy-up helpers
  drivers/driver.ts       the Driver interface: what a person does and reads, named for their goals
  drivers/web.ts          its one implementation; legacy.ts and new.ts give only where things are and two addresses
  drivers/read.ts         page, list and mail readers (one call per page)
  drivers/settle.ts       the one wait after an action
  specs/                  specs of built features (both applications run them)
  pending/                (empty, not in git) specs proven on legacy whose feature is not built yet (legacy runs them; new does not)
  pending-allowed.yaml    the pending tests the comparison may accept, each with a reason and the reviewer's approving
                          review; any other test that only legacy ran under pending/ fails the comparison
  parity-exceptions.yaml  the reviewer-approved exceptions, one test per entry
  lint/                   the spec lint (its README lists the rules it checks)
```

## Running it

- New application: `NEW_BASE_URL=http://localhost:3100 npm run e2e:new` (README of the repository).
- Legacy, pending specs included: `E2E_PENDING=1 npm run e2e:legacy` with legacy started from
  `schraj/seminars-legacy-env`. Restore its seeded state first (`scripts/reset.sh` of that repository): the lock spec
  leaves an account locked for 15 minutes, so a second run without a reset fails.
- CI runs the whole legacy suite on a fresh instance on every pull request and push to `main`.

## Rules for spec files

1. **One file per feature**, `F-<feature>-<words>.spec.ts`; one `describe` per story titled `[S-…] <story title>`; one
   test per acceptance criterion or flow, its title saying what is shown. Tag a test that signs in, or does one read
   or one write per area, with ` @smoke` at the end of its title.
2. **Only the driver.** Import from `../fixtures` only; act and read through `driver`. Never a selector, an address
   other than one read from a mail, or a branch on the application.
3. **Assert what the story fixes.** Exact wording where the story quotes it (the new application keeps legacy's words);
   the meaning otherwise. Pin today's behavior, odd or not. A defect the design fixes (section 14 of
   `docs/system-design.md`) gets two tests: the pin of legacy's behavior, and the corrected behavior tagged
   ` @new-only`; both are listed in `parity-exceptions.yaml` by the work item that builds the fix.
4. **Only seeded data on legacy.** Legacy has no page that creates an account or a seminar (#134): sign in as the
   accounts `accountsFor["F-xx.yy"]` gives your file, and book the seeded seminars below. Every booking a test makes
   carries a `uniq("<file>")` prefix in its dietary note (the only free text) and is cancelled again through its own
   mailed link before the test ends, so the places shown stay as seeded for the next test.
5. **A test creates what it asserts on.** Read mails only for your file's accounts and only those received after a
   mark the test took (`const since = await driver.markMailbox()`, then `readMailsTo(email, since)`). The mark lists
   the mails the mail catcher holds; it is not a clock time, since the mail catcher's clock and the runner's differ. Where a count of places matters, read it before and after your own action.
6. **No retries, no fixed waits, nothing focused or skipped.** The driver waits for the page.
7. **What a spec cannot show on legacy** (a 15-minute wait, a clock-change day, a database failure, an
   administrator's SQL) is not faked: list it in `COVERAGE.md` with the test level that holds it instead.

## Shared helpers (`support.ts`)

Specs use these rather than writing their own; they come in through `../fixtures` like everything else. Anything two
spec files would write the same way belongs here.

- `SEMINARS`: the table below, one entry per seeded seminar (number, title, day from today, time, room, capacity,
  description); `SITE_NAME`.
- `longDate(days)` ("Monday 14 December 2026", the booking page and the mail) and `listDate(days)` ("Mon 14 Dec
  2026", the list): the date that many days from today in Europe/London.
- `signedInAs(name)`: the top of a page for a signed-in person. `seededRows(rows)`: the list's seeded rows only.
- `cancelLinkIn(mail)`: the cancel link of a confirmation mail. `placesShownFor(driver, title)`: the list's Places for
  a seminar. `cancelBookingsMailedAfter(driver, people, mark)`: the tidy-up every booking test ends with.
- The types `Account`, `Driver`, `Mail`, `MailMark`, `PageView`, `SeminarRow`, `Seminar`.

Helpers here never assert and never touch a page: they act and read only through the driver. Wording a test asserts
stays in its spec, where a reader of the story sees it.

## The seeded seminars (both applications, dates from today in Europe/London)

| No. | Title | Day | Time | Room | Capacity | Active bookings (seed) | Booking open? |
|---|---|---|---|---|---|---|---|
| 1 | Statistics Refresher | +14 | 10:00 | Maths Building 1.05 | 20 | Anna, Helen | yes |
| 2 | Writing Grant Proposals | −14 | 14:00 | Library Seminar Room | 15 | Fiona | no (past, not listed) |
| 3 | Ethics in Fieldwork | +7 | 13:30 | Arts Tower 4.12 | 4 | Anna, Tom, Priya, David | yes ("Full", but takes one more) |
| 4 | Introduction to Research Data Management | 0 | 09:30 | Library Seminar Room | 25 | Sarah, Li | no (closed since 17:00 yesterday) |
| 5 | Spreadsheet Basics | −2 | 10:00 | IT Training Room | 12 | Tom (Marek's cancelled) | no (past, not listed) |
| 6 | Presenting with Confidence | +1 | 14:00 | Main Hall Room 2 | 16 | none | until 17:00 today: **do not book it** (the result depends on the hour) |
| 7 | Copyright for Teaching | +7 | 15:00 | Library Seminar Room | 30 | none | yes |
| 8 | Open Access Publishing | +30 | 11:00 | Library Seminar Room | 25 | Priya | yes |

On legacy, booking numbers 1-12 are the seeded bookings and new ones follow (the new application shows no numbers).
