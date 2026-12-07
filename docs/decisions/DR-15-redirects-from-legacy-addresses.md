# DR-15: Permanent redirects from legacy's three page addresses

Status: decided by the owner on #197 (https://github.com/schraj/sem-1-app/issues/197#issuecomment-7489817736); record
not reviewed by the operator. Replaces in part [DR-11](DR-11-addresses.md): its sentence "Legacy's addresses are not
answered" no longer holds for the three page addresses below; DR-11's new addresses and its reading rules stand.

## Decision

A GET or HEAD of legacy's list, sign-in and booking page addresses (`/index.php`, `/login.php`, `/signup.php`)
answers a permanent redirect (301) to the new address of the same page. Legacy's cancel page, its sign-out and every
other legacy file still answer "not found", and a form sent to an old address is not redirected.

## Summary

- **Chosen:** DR-11's alternative c for the three pages only, as the owner answered on #197 (item 4, #196): "yes,
  permanent redirects from the three page addresses (list, sign-in, booking page). Old cancel links: leave as they
  are." Bookmarks of those pages keep working; the address bar then shows the new address.
- **How:** `/index.php` goes to the list; `/login.php` goes to the sign-in page with its query carried as it is, so a
  destination in the address still works and is checked as any other (A7); `/signup.php?id=…` goes to the booking
  page with the id as given, so the booking page's own reading of the number decides, and a missing or unreadable id
  ends at the list as an unknown seminar does. Each Location is a path on this site, never built from a request header.
- **Costs:** one small middleware and its tests; browsers keep a 301 without limit, so these three paths cannot later
  be used for anything else.
- **Rejected:** redirecting `/cancel.php` (the owner: leave old cancel links as they are; a numbered link must never
  name a booking, DR-01), `/logout.php` (not one of the three pages the owner named), and redirecting forms (a 301
  turns a form into a GET, so nothing sent would arrive).
- **Revisit if** the owner wants old cancel links or sign-out links answered, or the old paths are to be retired.

## Read first in the briefing

§2 Walkthroughs A and B, which name each legacy address; §3 Glossary.

## Appendix A: what the decision rests on

- Legacy reads the sign-in destination from the `next` cookie, the form or the address (`login.php:6` at `cd6344d`),
  defaulting to `index.php`; the new sign-in page keeps that order and checks the result (A7, D-05). Carrying the
  query string of `/login.php` unchanged to `/sign-in` keeps a `next` in the address; the cookie is the browser's own
  and is sent again on the redirected request.
- Legacy reads the seminar number with PHP's `(int)` from `$_REQUEST['id']` (`signup.php:5`) and sends an unknown
  seminar to the list (`signup.php:6-9`), after asking for sign-in first (`signup.php:3`, `includes/common.php:36-41`).
  The redirect hands the last `id` of the query (PHP keeps the last of a repeated parameter) to the booking page as one
  encoded path segment, so `docs/design-changes.md` entry 4's reading applies unchanged and sign-in still comes first
  (A1).
- An `id` such as `//evil.example` becomes `/seminars/%2F%2Fevil.example`: one path segment, read as no number, which
  ends at the list. A query of `/login.php` stays behind `/sign-in?`, so it cannot change the Location's path or host.
- A form sent to an old address gets what any unknown address gives a form today: React Router's 405, shown as the
  failure page. Legacy's pages would have taken the form; the new application's forms never post there, so only a
  form kept from a legacy page could, and a redirect would lose what it sent.
- Tests: `test/integration/legacy-addresses.test.ts`; one parity test per feature in F-01.01, F-02.01 and F-03.01
  ("an old bookmark of …"), which run on both applications.

## Change log

- Created in the answers round (#196, #197); logged in `docs/design-changes.md` (entry 15).
