# DR-11: Addresses (URLs) of the pages and of the cancel link

Status: approved by the operator on PR #141 (review of 2026-12-07T06:44:03Z). Replaced in part by [DR-15](DR-15-redirects-from-legacy-addresses.md) (decided by the owner on #197; not reviewed by the operator): legacy's three page addresses now redirect to the new ones; the rest stands.

Chosen alternative: b (directed by the operator in the design review).

## Decision

The new application uses its own addresses, with no `.php` and no legacy paths, as the operator directed:
- `/` for the list;
- `/sign-in?next=` and `/sign-out`;
- `/seminars/<number>` for the booking page;
- `/bookings` for the booking submission, with the seminar number in the form;
- `/cancel?token=` for the cancel page, with the token in the form to confirm.

Legacy's addresses are not answered.

## Summary

- **Chosen:** new, readable addresses, directed by the operator ("don't keep the legacy .php in the urls", PR #141). The booking form posts to `/bookings` with the seminar number in the form body, so, as in legacy, a booking sent after the session ended returns the member to the list (S-01.03.03). The seminar number in `/seminars/<number>` is read by its leading digits, as legacy reads it.
- **Kept:** the parameter name `next`, its cookie precedence, the site-address-plus-path link (with legacy's double slash when the address ends in `/`), and sign-in before anything about the seminar is checked.
- **Costs:** the addresses are a listed difference that is not one of the allowed kinds, so it goes to the owner decisions as operator-directed. Legacy bookmarks get "not found". Legacy's cookie `id` and its form-over-address precedence on the booking page no longer apply. The drivers map each page to its address on each application.
- **Rejected:** (a) legacy's `.php` addresses, rejected by the operator; (c) new addresses with redirects from the legacy ones keep the `.php` paths answering, which the operator asked not to keep.
- **Revisit if** the owner wants legacy bookmarks to keep working (add redirects, alternative c).

## Read first in the briefing

§2 Walkthroughs A and B, which name each address; §3 Glossary.

## Appendix A: the alternatives

Each alternative was written by a separate subagent that saw none of the others. They are reproduced as written; where the record's decision differs from the alternative's text, the decision and Appendix C govern.

### DR-11 alternative a: As legacy, the same addresses

#### What it is
The new application answers at exactly the addresses legacy uses, with the same query parameters:
`/` and `/index.php` (list), `/login.php` and `/login.php?next=<destination>` (sign-in, GET form, POST attempt),
`/logout.php` (sign-out), `/signup.php?id=<seminar>` (booking form, GET and POST), `/cancel.php?id=<value>` (cancel
page, GET and POST). The `.php` suffix is only a path string; no PHP runs.
- **Server (Node):** one route table in the HTTP framework the design chooses elsewhere (e.g. Express or Fastify), one
  entry per address above, each method listed explicitly. Any other address gets a 404 (S-04.03.10's 404 kept; the
  downloadable schema/README/include files of B-21 simply do not exist).
- **Browser (React):** whichever rendering model DR-? picks, the router (e.g. React Router) uses the same path strings;
  if pages are client-rendered, the server returns the app shell for these five paths only, so a deep link or reload of
  `/signup.php?id=3` works and an unknown path is still a server 404.
- **Double slash:** the server normalises a leading `//` to `/` before routing, so `//cancel.php?id=…` (S-03.03.06,
  the address in every legacy-style mail) opens the cancel page.
- **Cancel link:** built as `<configured site_url>` + `/cancel.php?id=<value>` from configuration only (QR-17,
  S-04.01.06). Whether the shipped `site_url` keeps its trailing slash (double slash, B-15, kept as legacy unless
  decided otherwise) is a setting, not code. The value after `id=` is whatever DR-(cancel protection, Q-13) decides:
  the parameter *name* and path stay; the *value* changes from the sequential number to an unguessable token if Q-13 is
  answered "token" (B-08 is fixed, so `?id=13` stops working either way).
- **`next=`:** same parameter name and value shape legacy produces (`signup.php?id=3`, relative). The open redirect
  (B-01, B-02) is fixed: only a same-site relative path to one of the five pages is followed, else the list. The
  `next` cookie (S-01.01.11) is not read.
- **Sign-out:** the address `/logout.php` stays, but it changes state, so QR-24 requires it to refuse a cross-site
  request: either a POST from a header button styled as the legacy link, or a GET that checks `Sec-Fetch-Site`/`Origin`.

#### How it meets the requirements
- Serves the first priority directly: every step in the briefing's walkthroughs (A1-A12, B2-B3) names an address that
  works unchanged; the user guide draft can say "same" for every address.
- S-01.01.03, S-01.01.10, S-03.01.01 (return to the same booking address including `?id=`), S-01.02.01, S-03.02.03,
  S-03.03.06 (double-slash address), S-04.01.06, S-04.03.10 (404 elsewhere) hold with no difference entry.
- Parity: both drivers navigate to identical paths; specs can assert the address bar (`toHaveURL`) the same way on both
  sides with one base URL swap, and no driver maps addresses (the brief forbids drivers translating output).
- QR-17 (link from configuration only), QR-24 (sign-out/booking/cancel refused cross-site), QR-16 (test-only routes live
  under a separate prefix, off by default, and cannot collide with the five legacy paths).
- Strains: S-01.01.11 and S-03.03.06's "cookie named id wins" are not reproduced (defect fixes, listed as `legacy-bug`).
  The `.php` names are a legacy artefact a newcomer must accept as deliberate.

#### Costs
- **Build:** trivial: five path strings plus a `//` normaliser and the `next` allow-list (~30 lines and their tests).
- **Run:** none beyond the routes themselves.
- **Test/CI:** lowest of any option for parity: no address-mapping layer in drivers, no extra redirect specs; the
  unit tests are the `next` allow-list and the `//` normaliser. No added CI minutes.
- **Learn:** a newcomer sees `.php` paths in a Node/React codebase; one line in `docs/conventions.md` and a comment on
  the route table explain it ("addresses kept as legacy so existing links and bookmarks work").

#### Risks and early signs
- **Framework friction with `.php` paths** (a dev server or static handler treating `.php` as a file extension, a
  bundler's history fallback ignoring dotted paths). Seen early: the scaffold's `@smoke` spec on `/index.php` and a
  reload of `/signup.php?id=1` in the first E2E run.
- **`//` handling differs by framework** (some treat `//cancel.php` as a protocol-relative URL or a 404). Seen early: a
  unit test of the normaliser plus one parity spec opening the mail link as received.
- **Sign-out by GET left cross-site triggerable** if the QR-24 check is forgotten. Seen early: QR-24's integration test.
- **Readers mistake the paths for a PHP leftover** and "clean them up". Mitigation: a numbered statement that the
  addresses are kept, held by parity specs that assert the URL.

#### Cost of reversing it later
Low. Paths are in one server route table and one client router config; changing them means new path strings, a
permanent redirect from each old address (to keep mailed cancel links working), updating the drivers' base paths and any
`toHaveURL` assertions, and a `differences.md` entry. Mailed links already sent keep the old form, so the old
`/cancel.php` route (or its redirect) must then live as long as bookings can be cancelled.

### DR-11 alternative b: New addresses, no legacy paths

**What it is.** The new application chooses its own readable addresses and serves none of the `.php` ones:

| Page (legacy) | New address | Notes |
|---|---|---|
| List (`/`, `/index.php`) | `/` | only `/` |
| Sign-in (`/login.php?next=…`) | `/sign-in?next=<local path>` | header "Sign in" link is `/sign-in?next=/`; `next` must be a path on this site (starts with one `/`, not `//`, no scheme, no line break); otherwise the list |
| Booking (`/signup.php?id=7`) | `/seminars/7` | the seminar number stays a plain integer in the path, so "unknown or non-numeric number goes back to the list" (S-03.01.02) still has an address to test |
| Cancel (`/cancel.php?id=13`) | `/cancel/<token>` | token is an unguessable random value (e.g. 32 bytes from `node:crypto` `randomBytes`, base64url), not the booking number |
| Sign-out (`/logout.php`) | `/sign-out` | how it is triggered (link or form post) belongs to the session/CSRF decision |

- Client routing: React Router (declarative routes, one route per row above). The Node server answers the browser addresses
  in the table (whatever renders the page) and answers **404** for every other path, so `/login.php`, `/signup.php?id=7`,
  `/cancel.php?id=13` and any unknown address get a plain "Not Found" with status 404 (as legacy does for unknown
  addresses, S-04.03.10). There is no catch-all "serve the app shell for any path".
- Data calls live under `/api/…` and are not page addresses; test-only routes under `/test/…` exist only when switched on (QR-16).
- The cancel link is built in one function as `new URL('/cancel/' + token, SITE_URL)` from the configured site address
  (environment setting), never from the request (QR-17); `URL` resolution removes the double slash (B-15).
- The cancel page sends `Referrer-Policy: no-referrer`, and the request logger replaces the token in `/cancel/…` with
  `…` before writing, because the token in the path would otherwise be logged (QR logging rule: no cancel token in logs).

**How it meets the requirements.**
- Serves: S-01.01.03 and S-01.03.02 / S-03.01.01 (return to the seminar after sign-in, via `next=/seminars/7`);
  S-03.02.03, S-04.01.06 (link from configured address, QR-17); S-03.03.01–S-03.03.06 and Q-13 (token answer: cancel
  without sign-in, B-08 fixed: numbers no longer reach a booking); S-04.03.10 (unknown addresses 404).
- Fixes along the way, each to be listed: B-08 (`legacy-bug`, it exposes and loses data); B-01/B-02 if the `next` check
  is adopted (B-01 exposes users to other sites; whether that meets the defects rule is the security decision's call).
- Strains:
  - **Every changed address is a user-observable difference that fits no allowed kind** except where a `legacy-bug`
    covers it (the cancel link under B-08). `/login.php` -> `/sign-in`, `/signup.php?id=` -> `/seminars/`, `/logout.php`
    -> `/sign-out` must go into `docs/differences.md` as a regression with a recommendation and a `question` item for
    the owner. Bookmarks to `/login.php` or `/signup.php?id=7` give 404.
  - S-01.01.11 (any destination followed, cookie `next` wins), S-03.03.06 (number from form, address or cookie `id`;
    `//cancel.php` works) and the "address names the seminar" detail of S-03.01.02 (form number wins over address) have
    no counterpart; they become `legacy-bug` pairs or regressions.
  - S-04.03.10's other criteria (schema/README downloadable, include files answer 200) disappear; none is wanted.

**Costs.**
- Build: small. Five routes, one link builder, one `next` checker (a few lines, unit-tested), the 404 rule, the log redaction.
- Run: none beyond the token column (an indexed unique text column) owned by the data-model decision.
- Test: each driver keeps its own address table (`openBookingPage(7)` -> `/signup.php?id=7` on legacy, `/seminars/7`
  on the new one). This is the driver doing what a user does (typing an address), not translating output. Specs that
  type addresses (S-01.01.11, S-03.01.02, S-03.03.06, B-08) split into legacy pin + new behaviour: roughly 6-10 extra
  spec cases; negligible CI time. The cancel flow reads the link from the mail on both sides, so it needs no mapping.
- Learn: conventional REST-style paths that a newcomer recognises; the address table above is the whole map.

**Risks and early signals.**
- The owner rejects the address changes as unapproved regressions: shown at the design gate / owner-decisions round
  by the `question` item; the fallback is adding redirects from the `.php` paths (cheap, see below).
- A driver address table drifts from the routes: shown at once by the `@smoke` spec opening each page on both targets.
- Token leaks through logs, `Referer` or browser history on a shared machine: shown by an integration test that
  requests `/cancel/<token>` and asserts the log line lacks it and the header is present.
- A SPA fallback added later makes unknown addresses answer 200: an integration test that `/login.php` and `/nope` answer 404.
- An over-strict `next` check sends people to the list after sign-in instead of the seminar: the S-03.01.01 parity spec fails.

**Cost of reversing it later.** Low for page paths: adding legacy paths back is a few server routes or 301 redirects
(`/login.php?next=` -> `/sign-in?next=`, `/signup.php?id=` -> `/seminars/`), plus driver table entries and the
differences entries removed. The cancel link format is costly to reverse once mails are sent: every link already in an
inbox embeds `/cancel/<token>`, so that path must be served for as long as any booking is open, whatever replaces it.

### DR-11 alternative c: New addresses plus permanent redirects from the legacy paths

#### What it is
- **New addresses** for every page: `/` (seminar list), `/sign-in?next=<path>` (sign-in), `/sign-out` (signs out, then `/`,
  as legacy's `logout.php` does), `/seminars/:id` (booking page, GET shows the form, POST books), `/cancel/:token` (cancel
  page, GET shows the question, POST cancels). `:token` is the unguessable cancel token that Q-13's recommended answer and the B-08 fix require.
- **A fixed table of legacy paths answered by the Node server itself**, before the React app's catch-all route, so they
  are real HTTP redirects and not client-side ones. GET and HEAD only; any other method on a legacy path gets 404.
  | Legacy request | Answer |
  |---|---|
  | `/index.php` | 301 to `/` |
  | `/login.php?next=X` | 301 to `/sign-in?next=X` (X passed on unchanged; the sign-in page checks it, see below) |
  | `/logout.php` | 301 to `/sign-out` |
  | `/signup.php?id=N` | 301 to `/seminars/N`, where N is legacy's "leading digits" reading; no digits, or 0, gives 301 to `/` (S-03.01.02) |
  | `/cancel.php?id=N`, `//cancel.php?id=N` | 301 to `/cancel/-` (a page with no booking), which shows "This booking could not be found, or it has already been cancelled." |
  The `/cancel.php` row never turns a number into a booking. If it did, B-08 would come back. No legacy data is migrated (out of scope), so no old
  link can name a booking of the new application anyway.
- Every `Location` is a **relative path** built only from the table and the parsed digits. The request's `Host` header and the raw query text
  are never echoed (apart from `next`, which is passed on unchanged and checked where it is used). A leading `//` in a path is collapsed before
  matching, so the mail's old double-slash form also matches.
- **Sign-in destination** (`next`): followed only when it is a same-site path. It must start with one `/`, must not start with `//` or `/\`,
  and must contain no line breaks. Anything else goes to `/` (B-01, B-02). A legacy-style relative value such as `signup.php?id=7` is
  read as `/signup.php?id=7`. That address then redirects through the table, so a sign-in link made for legacy still lands on the
  booking page.
- **Cancel link in the mail**: the configured site address plus `/cancel/<token>`, joined with exactly one slash (QR-17).
- Implementation: one route module (about 30 lines) in the server's HTTP framework, holding a declarative table and one
  `res.redirect(301, …)` per row. Security headers apply to redirect responses as to every other response (QR-20).

#### How it meets the requirements
- Serves S-01.01.03, S-01.03.01, S-01.03.02 and S-03.01.01: "Sign in" leads to `/sign-in?next=/`, and a booking page opened while signed out leads to
  `/sign-in?next=/seminars/N` and comes back to it. Serves S-01.02.01 (`/sign-out`) and S-03.01.02 (unknown or non-numeric id goes to the list, also
  through `/signup.php`). Serves S-03.03.01 to S-03.03.05 at `/cancel/:token`.
- Fixes B-08 (Q-13 token answer), B-01 and B-02 (checked `next`), and B-15 incidentally (the link changes anyway). These are `legacy-bug` entries.
- Holds QR-17 (no `Host` use, in redirects and in the mail) and QR-20 (headers on 301s).
- **Strains:** the address-bar addresses themselves differ from legacy (`/seminars/7` instead of `/signup.php?id=7`). This is not a floor item, not
  "Appearance" and not a defect fix, so under the brief it is a **regression to list in `docs/differences.md` with a
  recommendation** until the owner approves it, and it needs a `question` item. The redirects keep every bookmark and typed legacy
  address working, which limits what a user actually loses to seeing a different address.
- S-03.03.06 (number read from form, address or a cookie `id`, cookie winning) and S-03.01.02's cookie and form precedence do not carry
  over: the booking is named only by the path segment. Each is a listed difference under B-08 and B-16, or a regression if the reviewer
  holds otherwise. S-04.01.06 changes from `/cancel.php?id=` to `/cancel/<token>` (under B-08).

#### Costs
- **Build:** small. Five new routes (normal work in any case), one redirect table, and one `next` checker. About half a day including tests.
- **Run:** nothing measurable. Each legacy-path visit costs one extra round trip, and browsers then cache the 301.
- **Test:** integration tests over the table: status, `Location`, no `Host` echo, `//` collapse, digit parsing, 404 for POST, and headers present.
  Unit tests for the `next` checker, using legacy's attack inputs (B-01, B-02). **One parity spec that runs on both
  applications:** a user opens `/index.php`, `/login.php` and `/signup.php?id=<open seminar>` and sees the same pages. Legacy serves these
  natively and the new application redirects, so the spec is honest without driver translation. CI cost: about 1 spec file, a few seconds per run on each target.
- **Drivers:** each driver knows its own application's addresses, for example `openBookingPage(id)` goes to `/signup.php?id=` or to `/seminars/`.
  Specs that read "the address after sign-in" compare what the driver reports. The address difference is listed, not hidden.
- **Learn:** a newcomer sees two sets of addresses. The table needs a one-line comment saying why it exists (bookmarks and links in old
  mails), and a statement in the design so that it is not removed as dead code.

#### Risks and early signals
- **Old cancel links mislead.** A member with a legacy mail would see "could not be found" for a booking that existed in legacy. Signal: not
  testable here, because nothing is migrated. Note it for the owner (Q-13 already says old numbered links stop working).
- **The redirect table becomes an open redirect** if someone later echoes query text into `Location`. Signal: the integration test that
  sends `/signup.php?id=//evil.example` and `/login.php?next=https://evil.example` and expects a same-site result.
- **301 caching.** Browsers keep permanent redirects without limit, so reusing a legacy path later is unreliable for people who visited it.
  Signal: any later proposal to reuse a `.php` path.
- **Owner rejects the new addresses** (the regression above). Signal: the answer to the question item at the design gate.

#### Cost of reversing it later
- **Back to legacy addresses:** rename five routes and invert the table (new addresses redirect to legacy ones). Update the links built in pages and
  the `next` values, update the driver's address map, and rewrite the redirect tests. Old mails with `/cancel/<token>` links must keep
  working, so that route stays. About a day. Browsers that cached the 301s keep sending users to the new addresses until their caches clear.
- **Dropping the redirects:** delete one module and its tests. Bookmarks to `.php` addresses then get 404.

## Appendix B: the attack

Written by a subagent that wrote none of the alternatives; it names the requirements it tested each against.

### DR-11 attack: addresses of the pages and of the cancel link

Tested against `requirements/requirements.md` and `docs/quality-requirements.md` (build-1, `main`), the brief's fixed
constraints, the defects rule and the parity-driver rules. Severity: fatal / serious / minor.

#### Alternative a: as legacy, the same addresses

1. **Token in the query string reaches the log** (QR-08). The cancel value moves to `?id=<token>`, but nothing says the
   request log leaves it out. Common request loggers write the whole `req.url` by default. The alternative names no redaction
   and no `Referrer-Policy`, so QR-08's test ("search the captured log for a cancel link token") fails as built. **Serious**
   (the fix is cheap, but the alternative does not count it).
2. **Sign-out protection as written does not work** (QR-24, S-01.02.01, B-06). "A GET that checks `Sec-Fetch-Site`/`Origin`":
   browsers send no `Origin` on a GET navigation, so `Origin` cannot be the fallback. Browsers without Fetch Metadata are
   then either unprotected or refused. The POST variant turns the header's "Sign out" link into a button, and that difference
   must be listed. Neither variant is costed. **Serious.**
3. **The `//` normaliser is a trap** (S-03.03.06, S-03.02.03). If it is written with the WHATWG `URL` parser, `//cancel.php?id=…`
   parses as host `cancel.php`. Some routers 404 the path before custom middleware runs. The alternative names this as a risk,
   so it is counted. If B-15 is kept, every new mail carries `//`, and every route must survive it for as long as mails exist.
   **Minor.**
4. **Claim error: "hold with no difference entry"** for S-03.02.03 and S-04.01.06. Both stories say the link carries the
   *booking number*. Under the B-08 fix the value becomes a token, which is a listed `legacy-bug` difference with a legacy pin.
   The address keeps its shape, but these stories do not hold as written. **Minor** (bookkeeping).
5. **Booking-address reading rules are silent** (S-03.01.02, S-03.01.01). Keeping `/signup.php?id=` means also keeping the
   following, which this decision owns because they are about how the address is read, and none is mentioned:
   - "leading digits" (`8abc` is seminar 8);
   - "the form's number beats the address's";
   - "sign-in first, before the number is checked".

   **Minor.**
6. **S-04.03.10 / B-21** (folder address gives 403, schema and README downloadable, include files give 200). The alternative
   drops these and says they "simply do not exist". Dropping them is a user-observable difference. B-21 fits the defects rule
   only if exposing the schema and the database path counts as "exposes data", and the alternative assigns no kind. **Minor**
   (the same in b and c).
7. **Driver fit: good.** Identical paths mean no per-driver address table, and `toHaveURL` is comparable on both sides.
   No attack found.

#### Alternative b: new addresses, no legacy paths

1. **Every renamed address is a regression under the brief** (first priority; differences only of the allowed kinds).
   `/login.php`→`/sign-in`, `/signup.php?id=`→`/seminars/`, `/logout.php`→`/sign-out` and `/index.php` fit no allowed kind,
   and any bookmark or typed legacy address returns 404. The alternative admits this needs owner approval that does not exist.
   Until he approves, the first-priority constraint is not met. **Fatal.**
2. **The open-redirect fix is incomplete** (B-01, S-01.01.11, QR-24 context). The rule is "starts with one `/`, not `//`, no
   scheme, no line break", which admits `/\evil.example`. Browsers normalise the backslash to `//evil.example`, so the
   redirect still leaves the site. **Serious** (the fix is claimed, but B-01 stays open).
3. **The link builder drops any path in the site address** (QR-17, S-04.01.06). `new URL('/cancel/' + t, SITE_URL)` resolves
   the leading `/` against the origin. A site address with a path (for example `https://host/seminars/`) loses its path, and
   the mailed link breaks. The claim "URL resolution removes the double slash" is true only because it also throws away the
   path. **Serious** (a defect not counted, though nothing is deployed in this run).
4. **Non-defect reading rules become "legacy-bug pairs or regressions"** (S-03.01.02, S-03.03.06). The legacy-bug kind
   requires that the defect loses, corrupts or exposes data, or blocks a task. These rules do not:
   - `8abc` → seminar 8: `/seminars/8abc` is unspecified (404? list? sign-in first, as S-03.01.01 demands?);
   - the form's number beats the address's.

   They are therefore more regressions, not legacy-bug pairs. **Serious.**
5. **Address comparison through drivers** (S-01.01.03, S-03.01.01 "same address, including the seminar number"; parity
   rules). The spec can no longer assert one URL on both sides. Each driver must interpret its own URL as "the booking page
   of seminar N", which comes close to translating output. Specs that test the address itself, as opposed to the page's
   content, need care in review. **Minor.**
6. **Self-estimate of "6-10 extra spec cases, negligible"**: plausible, but it does not include the legacy pins required for
   each `legacy-bug` pair, nor the 404 specs for old addresses. **Minor.**
7. **Log redaction and `Referrer-Policy` are addressed** (QR-08): the alternative handles QR-08. No attack.

#### Alternative c: new addresses plus permanent redirects from the legacy paths

1. **The address bar still differs from legacy** (first priority). The redirects keep bookmarks working, but the visible
   addresses are still a difference of no allowed kind, which the alternative admits. Every walkthrough step in the briefing
   that names an address (A9, B2, B3) reads differently. The constraint is not met without the owner's approval. **Fatal**
   (with less harm to users than b).
2. **`/logout.php` 301 → `/sign-out` conflicts with QR-24** (S-01.02.01, B-06). The alternative describes `/sign-out` as
   "signs out, then `/`", which means a GET, and that is cross-site triggerable, contrary to QR-24. If sign-out instead
   becomes POST-only, the 301 from a GET bookmark lands on a refused method. The alternative resolves neither case.
   **Serious.**
3. **The `/signup.php` row contradicts S-03.01.01.** "No digits, or 0, gives 301 to `/`" applies even when the visitor is
   signed out. S-03.01.01 requires sign-in first "before anything about the seminar is checked, also for an unknown or
   non-numeric seminar number", and legacy sends such a visitor to `login.php`. A parity spec that types the legacy address
   would diverge. `/seminars/8abc` and `/seminars/abc` are also unspecified. **Serious.**
4. **Token in the path is not kept out of logs or `Referer`** (QR-08). `/cancel/<token>` appears in every default request
   log line, and the alternative names no redaction. **Serious** (cheap, but not counted).
5. **`next` is passed "unchanged" into `Location`** (B-02, QR-07). The value must be re-encoded. A raw CR/LF makes Node's
   `setHeader` throw (`ERR_INVALID_CHAR`), which gives a 500 instead of the list. That contradicts the stated "anything else
   goes to `/`". **Minor.**
6. **Claim error: the reading rules are "listed difference under B-08 and B-16".** B-16 is cross-site booking and says
   nothing about the precedence between the form's number and the address's, or about the cookie `id`. The booking-page rules
   in S-03.01.02 are not defects, so they are regressions. **Serious** (misclassified differences).
7. **Magic value `/cancel/-`**: `-` is a base64url character. This is safe only while tokens have a fixed length well above
   1, and the alternative does not say so. **Minor.**
8. **Cost claims**: "half a day" and "one parity spec" are plausible. The parity spec that types legacy addresses on the new
   application is honest, because the redirect is the application's own behaviour. `res.redirect` assumes Express, a choice
   made in another decision. **Minor.**

#### Worst finding per alternative

- a: The token in `?id=` is logged by default and no redaction is planned (QR-08). The GET-with-`Origin` sign-out check
  does not work (QR-24). Both are serious.
- b: Renamed addresses with no redirects are regressions of no allowed kind, and bookmarks return 404 (first priority).
  Fatal.
- c: The new visible addresses remain regressions of no allowed kind until the owner approves (first priority). Fatal.
  The worst technical flaw is the `/logout.php` → `/sign-out` conflict with QR-24 (serious).

## Appendix C: how the attack's findings on the chosen alternative are handled

- **Token in `?id=` logged: adopted** (DR-04 X1).
- **Sign-out protection: resolved by keeping legacy's behaviour.** A cross-site sign-out loses, corrupts or exposes
  nothing and blocks no task (the member signs in again), so the defects rule keeps it (S-01.02.01, B-06 for sign-out).
  The first draft's Fetch-Metadata check was removed after the consistency review found it contradicted QR-24 and the
  summary. QR-24 now names sign-in, booking and cancelling.
- **`//` normaliser: adopted** (DR-04 C1).
- **"No difference entry" claim: corrected.** The value changes from a number to a token (B-08 difference).
- **Booking-address reading rules: adopted.** Leading digits, the form wins over the address, and sign-in comes first. Each
  is kept and specified.
- **B-21 (folder 403, schema and README downloadable, include files 200): adopted.** The new application serves none of
  these. Exposing the schema and the database path counts as exposing data, so it is listed as a `legacy-bug` with a
  legacy pin.
- **Design attack F16 (reviewer): adopted.** The cancel token is not read from a cookie. It comes from the address on GET and from the form on POST, as part of the B-08 difference.
- **Operator's design review (PR #141): decision changed from (a) to (b).** The operator commented on the design: "don't keep the legacy .php in the urls". The findings of the attack on (b) are answered as follows:
  - **regression of no allowed kind:** listed in `docs/differences.md` as operator-directed, and carried to the owner decisions;
  - **open-redirect with `/\`:** A7 already forbids it;
  - **link builder drops a path in the site address:** the link is the configured address followed by the path, joined as text, not resolved with a URL parser;
  - **`/seminars/8abc`:** read by its leading digits, as legacy reads the number;
  - **drivers comparing addresses:** each driver maps a page to its own address, and specs assert the page, not the text of the address.

## Change log

- Created in the design pull request.
- Design review round 1 (operator, PR #141, before approval): the operator directed new addresses ("don't keep the legacy .php in the urls"); chosen alternative changed from a to b; Appendix C note added.
- After approval: status line updated to record the operator's approval.
- After approval (answers round): status line names DR-15, which replaces in part "Legacy's addresses are not answered" for the list, sign-in and booking page addresses (the owner on #197); decision and summary unchanged. Logged in `docs/design-changes.md` (entry 15).
