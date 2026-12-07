# DR-13: The one default styling approach

Status: approved by the operator on PR #141 (review of 2026-12-07T06:44:03Z).

Chosen alternative: a.

## Decision

Every page is styled by one stylesheet, the classless build of Pico CSS (pinned, served from the application's own origin). It is used on every page with its default light theme and no overrides. No other styling is used.

## Summary

- **Chosen:** Pico CSS classless, which styles semantic HTML with no classes. React renders the whole document, so `body > header/main/footer` match (spikes S1 and S4). No inline styles or fonts, and one small site icon made for this application as the only image; the CSP keeps `style-src 'self'`. Where legacy uses colour ("Full" in red, red and green messages), its words already carry the meaning and stay.
- **Costs:** one pinned stylesheet dependency; the new look is one `approved-change`; a test that no stylesheet or image request fails (QR-23).
- **Rejected:** (b) Mantine's injected styles need a nonce or `unsafe-inline`; (c) a hand-written stylesheet drifts toward legacy's look; legacy's own look is excluded by the operator.
- **Revisit if** a page needs components Pico does not style.

## Read first in the briefing

§2 Walkthrough A screenshots (legacy's look, which is not reused).

## Appendix A: the alternatives

Each alternative was written by a separate subagent that saw none of the others. They are reproduced as written; where the record's decision differs from the alternative's text, the decision and Appendix C govern.

### DR-13 alternative a: Pico CSS (classless build), served as a static file

#### What it is
- One stylesheet: `@picocss/pico` (MIT, maintained, v2.x pinned exactly in `package.json`), its **classless** build
  `css/pico.classless.min.css`. It styles plain semantic HTML (`header`, `main`, `footer`, `nav`, `table`, `form`,
  `label`, `input`, `textarea`, `button`, `small`, `strong`) with no classes in the markup.
- The React front end imports it once at its entry (`import '@picocss/pico/css/pico.classless.min.css'`); the
  production build (Vite) emits it as a hashed `.css` file under the app's own origin, linked from `index.html`, served
  by the Node server with the other static assets and a long cache lifetime. No CDN, no web font, no image files.
- The light theme is fixed (`<html data-theme="light">`) so the look does not change with the visitor's system setting
  and screenshots stay stable. At most a handful of lines of our own CSS, none planned; no colour tokens are overridden.
- Meaning is carried by words: "Full" / "<n> left" stay words (may be `<strong>`); errors and confirmations keep
  legacy's wording ("Sorry, ...", "Thank you, your place is booked. ..."); notes use `<small>` (Pico mutes it, no
  meaning added). No component library, no CSS-in-JS, no utility framework.

#### How it meets the requirements
- Appearance constraint: one default styling approach on every page; nothing of legacy's look or images reused; the new
  look is one `approved-change` row in `docs/differences.md`.
- S-04.03.06 / QR-12: colour never alone; Pico's defaults add no meaning, the words carry it. Labels enclosing fields,
  the table with header cells and button texts (S-04.03.07) are plain HTML that Pico styles as they are, so the parity
  driver finds fields by label and columns by heading on both applications unchanged.
- QR-20 (CSP): the stylesheet is same-origin, so `style-src 'self'` suffices; Pico needs no inline style and no script.
  Pico embeds small SVG icons as `data:` URIs (select chevrons, checkbox ticks, `aria-invalid` marks); our pages use
  none of those elements/attributes, but the policy should allow `img-src 'self' data:` so a later field cannot cause a
  CSP violation. Vite's dev server injects CSS inline; the CSP is checked against the production build only.
- QR-23: one stylesheet request and no image requests per page; the E2E check "no stylesheet/image request fails" has
  exactly one thing to watch per page. A data-URI blocked by CSP would show as a console CSP error, so the same test
  should also fail on CSP violation messages.
- S-04.03.04: "the stylesheet is cacheable" is kept (hashed file, cache headers); pages stay no-store.
- QR-24 strain: if sign-out becomes a form button (not a GET link), Pico renders `<button>` full-width and prominent
  inside `nav`; it needs to be inside a small form and may need one or two lines of own CSS to sit in the header line.

#### Costs
- Build: an `npm install` and one import line; markup is plain HTML, so no styling work per page. Hours, not days.
- Run: one ~70 kB (about 10 kB gzipped) cacheable file per first visit; nothing else.
- Test: nothing extra beyond QR-23's E2E check; no CI time added (no visual-regression suite needed). Unit tests of
  React components need no CSS setup.
- Learn: almost nothing: "write semantic HTML; Pico styles it". Pico's docs are short. A newcomer must learn not to
  add classes or inline styles (a lint rule can forbid `style=` / `className` in page components if wanted).

#### Risks, and what shows each early
- Pico's classless defaults misfit a legacy layout element (e.g. the header's "Signed in as ... | Sign out" line, the
  six-column table on a narrow screen): seen in the first page built in the scaffold and in the briefing-style
  screenshots of the user-guide walkthrough.
- An upgrade changes the look or adds `data:`/font requests: pin the exact version; QR-23's test and the CSP-violation
  check fail on any new failing request.
- A text-matching parity assertion depending on CSS (e.g. `text-transform`, `::before` content): Pico adds no generated
  text to these elements; a parity spec reading visible text would show it at once.
- Contrast: Pico's default palette targets WCAG AA; an automated check (e.g. axe in one E2E test) would reveal a miss,
  but none is required by a story.

#### Cost of reversing it later
Low. The markup has no Pico classes, so replacing it means removing one dependency and one import line and adding the
replacement stylesheet (or a component library, which would mean rewriting each page's markup into its components:
5 pages, a few hours). The CSP `img-src data:` allowance would be dropped if no longer needed; QR-23's test stays as is.

### DR-13 alternative b: A component library's default theme (Mantine, default theme, unmodified)

#### What it is
- **Library:** Mantine (`@mantine/core` v7 or later, with its peer `@mantine/hooks`), used with its **default theme and no
  custom theme object**. This is chosen over MUI because Mantine v7+ ships its styles as a plain, prebuilt
  stylesheet (`@mantine/core/styles.css`) instead of injecting CSS-in-JS at runtime, so it fits a strict content
  security policy (QR-20); MUI's Emotion engine injects `<style>` tags at runtime and needs a nonce on every response.
- **Where it lives:** the React front end imports `@mantine/core/styles.css` once and wraps the app in one
  `<MantineProvider>` (light scheme fixed, no colour-scheme switch). The bundler (the front end's build tool) emits
  the CSS as one hashed file served from the application's own origin with the JS bundle. No CDN, no web font
  (Mantine's default is the system font stack), **no images and no icon set** (legacy uses none; S-04.03.06).
- **Components used, and only these:** `AppShell` or a plain `Container` for the header/main/footer frame, `Title`
  (one `h1` per page), `Table` (the seminar list, with real `<th>` header cells), `TextInput`/`PasswordInput`/
  `Textarea` with `label` (email, password, dietary needs), `Button`, `Anchor`, `Text` (notes, footer). Messages
  (error/confirmation) are a `Text` paragraph, not `Alert`, so no `role="alert"` is added (S-04.03.07 says legacy
  announces nothing). "Full" stays the word "Full"; colour, if any, is the default theme's and adds nothing.
- **Rule for every page:** no `style=` props, no `sx`/`styles` overrides, no own stylesheet. A lint rule forbids
  importing CSS other than Mantine's and forbids `style`/`styles` props, so "one default approach" is checked.

#### How it meets the requirements
- **Appearance constraint:** new look, legacy's `style.css` and look not recreated; one approach on every page
  (listed once in `docs/differences.md` as `approved-change`).
- **S-04.03.06 / QR-12 (never by colour alone):** all states stay words ("Full", "<n> left", "Sorry, ...", "Thank you,
  your place is booked. ..."); the theme's colours are decoration. QR-12 titles/headings are unaffected (titles set
  per page; `Title order={1}` once).
- **S-04.03.07 / QR-12 labels:** Mantine renders `<label for>` tied to the input, so Playwright `getByLabel` finds every
  field on both applications. Strain: legacy's label *encloses* the input; Mantine's does not. Not observable to a
  user; the parity driver must locate by label text, never by DOM structure.
- **S-01.\*/S-03.\* wording, fields and buttons:** unchanged; labels and button texts are passed as plain strings.
  Strain: `PasswordInput` adds a show/hide toggle button legacy lacks. Use `TextInput type="password"` instead to keep
  the fields and steps as legacy has them (otherwise a regression to list).
- **QR-20 CSP:** `style-src 'self'` works for the stylesheet, but `MantineProvider` writes theme CSS variables in an
  inline `<style>` element, and some components set inline `style` attributes (CSS variables). Needs either a per-
  response nonce passed through `getStyleNonce`, or `style-src 'self' 'unsafe-inline'` limited to styles (scripts stay
  strict). The design must pick one; a nonce means the HTML shell is rendered per request.
- **QR-23:** one same-origin CSS file, no fonts, no images: the E2E check has very little to watch and passes unless the
  build or static serving is broken.
- **S-04.03.04:** the stylesheet stays cacheable (hashed name), pages `no-store`, as legacy.

#### Costs
- **Build:** small. No CSS written; each page is composed from ~8 components. Adds two runtime dependencies plus
  Mantine's PostCSS preset only if Mantine's mixins are used (they are not; the prebuilt CSS needs none).
- **Run:** one stylesheet (~200 KB unminified, ~25 KB gzipped for `@mantine/core` styles) and Mantine's JS in the
  bundle (~tens of KB gzipped for the components used). Negligible for six pages.
- **Test/CI:** no extra jobs. Unit tests rendering Mantine components need `MantineProvider` in the test wrapper and
  `window.matchMedia` stubbed in jsdom (documented Mantine setup). No visual-regression tests needed.
- **Learn:** a newcomer learns Mantine's component props; docs are good and conventional. One rule to remember: no
  style overrides, no `Alert`, no `PasswordInput`.

#### Risks, and what shows each early
- **CSP breaks styling** (inline style/variables blocked): pages render unstyled. Shown by the scaffold's first E2E
  run if the QR-20 header is on from the first commit, and by a browser-console CSP-violation check in the QR-23 test.
- **Library markup adds behaviour legacy lacks** (ARIA roles, toggles, focus handling): shown when the parity specs for
  sign-in and booking run on both apps; review each component against S-04.03.07 when first used.
- **Major-version churn** (Mantine v6 to v7 changed the whole styling engine): pin the major version; Renovate-style
  upgrades are deliberate.
- **Drift to custom styling** over time: the lint rule fails the build.
- **Server-rendered pages:** if the design renders HTML on the server without React hydration, Mantine still works
  (its CSS is static) but its components are React-only; shown when the rendering decision is made.

#### Cost of reversing it later
Moderate and contained: the front end's page components (six pages, ~8 component kinds) import Mantine; replacing it
means rewriting their JSX to other components or plain elements and swapping the stylesheet import. Specs do not
change if drivers find elements by label, role and text (as QR-12 requires). CSP setting may relax or tighten. No
data, server or mail code depends on it.

### DR-13 alternative c: One small hand-written stylesheet

**What it is**
- One CSS file, `web/src/styles/app.css`, of about 120 to 150 lines, written for this application. It is imported once in
  the React entry point (`main.tsx`). Vite bundles it into one hashed file (`/assets/index-<hash>.css`), and the Node
  server serves it from its own origin with the other built assets. No component library, no CSS-in-JS, no CSS
  modules, no preprocessor, no Tailwind. The only toolchain is what Vite already does with plain CSS: bundling,
  minifying and hashing.
- What it contains: a system font stack (no web fonts, nothing loaded from another host); a neutral palette in
  custom properties (`--fg`, `--muted`, `--accent`, `--error`, `--ok`, `--border`) in one `:root` block; base element
  rules (body, headings, links, `table`/`th`/`td`, `label`, `input`, `textarea`, `button`) so most markup needs no
  class; a page frame (`header` with the sign-in/sign-out area at top right, `main`, `footer`); and a handful of
  semantic classes used the same way on every page: `.message.error`, `.message.ok`, `.note` (smaller, muted text),
  `.full` (the word "Full" in the list). A visible `:focus-visible` outline and a narrow-screen rule (`max-width`
  media query) for the table and form.
- **Never by colour alone:** every class that sets a colour stands beside words that already carry the meaning ("Full",
  "Sorry, …", "Thank you, your place is booked. …"). The stylesheet adds no meaning: error and confirmation boxes also
  differ by a text-free border style, but the wording is the carrier. A short comment header in the file states this
  rule, and the class list is the full vocabulary of the look.
- No images at all (legacy has none; none are reused). No favicon file is referenced, or one same-origin SVG favicon is
  shipped in `public/` so the browser's automatic `/favicon.ico` request does not fail (QR-23).

**How it meets the requirements**
- Appearance constraint and `approved-change` "new look": one approach, one file, used by every page because it is
  imported at the root; there is no second way to style anything.
- S-02.01.04, S-04.03.06: "Full" and every message remain words; colour is decoration (`.full` bold + colour,
  `.message` boxes). Q-07 unaffected: the stylesheet does not hide or mark closed seminars.
- QR-12, S-04.03.07: styles target native elements (`label` around fields, `table` with `th`), so the markup stays the
  accessible markup the parity specs locate by label and heading; the stylesheet never needs wrapper `div`s or ARIA.
- QR-20: the CSP can be strict, `style-src 'self'` with no `'unsafe-inline'` and `img-src 'self'`, because the
  bundle has no runtime-injected styles and the app uses no `style=` attributes (enforce with a lint rule:
  `react/forbid-dom-props` for `style`). `font-src` can be `'none'`.
- QR-23: one stylesheet request per page, same origin, built at build time; the E2E check that watches for failed
  stylesheet/image requests has exactly one stylesheet (and at most a favicon) to see.
- S-04.03.04 (stylesheet cacheable): the hashed asset can be served with a long cache lifetime while pages stay
  no-store; an `approved-change` only in look, not in caching behaviour.

**Costs**
- Build: about half a day for the file and the page frame; no new dependency. Each page afterwards costs nothing to style.
- Run: one small (~3 KB minified) same-origin file; no runtime cost.
- Test and CI: no extra job. QR-23's E2E check and one CSP integration check cover it; a Stylelint step with
  `stylelint-config-standard` is optional (a few seconds) and is the only possible new dev dependency.
- Newcomer: plain CSS everyone knows; one file to read in five minutes. The cost is discipline: they must reuse the
  existing classes and not add a second stylesheet or inline styles (stated in conventions; the inline-style lint
  rule enforces part of it).

**Risks and early signals**
- Drift: a page adds its own CSS file or `style=` attributes. Shows early as a lint failure, or as a CSP violation in
  the browser console during E2E (strict `style-src 'self'` blocks inline style).
- Hand-written form and focus styling is less polished than a library's (contrast, focus ring, disabled states).
  Shows early by running an automated contrast check (e.g. axe in one E2E smoke test) on the four pages.
- Economy objection: "hand-writing what a library does". Mitigation: the job is only a few element rules; no library
  function is re-implemented. A reviewer flagging growth past ~200 lines is the signal to reconsider.
- Look judged too plain by the owner. Shows at the first screenshots in the user guide draft; cheap to adjust.

**Cost of reversing it later**
- Low. Pages use native elements and a few class names; replacing the file with a component library means rewriting
  the JSX of four pages and the frame to use that library's components, loosening the CSP if the library injects
  styles at runtime, and re-running the parity suite (which reads labels, headings and words, not styles, so it should
  stay green). About one to two days; no data, interface or test-assertion change.

## Appendix B: the attack

Written by a subagent that wrote none of the alternatives; it names the requirements it tested each against.

### DR-13 attack: the one default styling approach

Read: `brief.md`, `alts/DR-13-a.md` (Pico classless), `-b.md` (Mantine default theme), `-c.md` (hand-written
stylesheet); in the app repo `requirements/requirements.md` (S-02.01.04, S-04.03.04, S-04.03.06, S-04.03.07) and
`docs/quality-requirements.md` (QR-12, QR-20, QR-23, QR-24). Legacy source not opened. Library behaviour below is from
general knowledge of the libraries and of CSP; items marked "verify" should be checked in the spike or scaffold.

Common to all three (not counted against any one): Vite's dev server injects CSS with `<style>` elements, so a strict
CSP can only be tested against the production build; each alternative says so or relies on it. And React sets the
`style` prop through the CSSOM (`element.style.setProperty`), which CSP does not block, so in a client-rendered app a
stray `style=` never shows as a CSP violation; only a lint rule catches it.

#### Alternative a: Pico CSS, classless build

1. **Classless layout selectors assume children of `<body>`** (QR-12, appearance constraint, economy) - `serious`.
   Pico v2's classless build gives the page width, centring and padding through selectors of the form
   `body > header`, `body > main`, `body > footer` (verify against the pinned version). A React app renders inside
   `<div id="root">`, so those rules do not match: the page frame comes out full-width and unpadded. Fixing it needs
   either own CSS (the alternative plans "none") or a Sass build of Pico with its root-element setting changed to
   `#root`, which adds a Sass toolchain that the alternative's cost ("an npm install and one import line") does not
   include.
2. **`img-src data:` widens the CSP** (QR-20) - `minor`. Pico embeds SVG `data:` URIs for select, checkbox,
   `aria-invalid`, `aria-busy` and details. The alternative proposes allowing `data:` in `img-src` "in case". That
   loosens the floor item for elements no page uses. Keeping `img-src 'self'` and failing on CSP violations would be
   stricter. The record must choose one.
3. **QR-23's test cannot see `data:` images** (QR-23) - `minor`. Playwright does not report `data:` URLs as network
   requests, so a blocked Pico icon would never show up as a "failed image request". The alternative's extra check
   (fail on CSP console messages) is necessary, not optional, and is a second mechanism to build and keep.
4. **Form controls are restyled by the defaults** (S-04.03.07, QR-24) - `minor`. Pico makes text inputs and textareas
   100% wide, and `input[type=submit]` too. The alternative says `<button>` is full width; that was Pico v1, and v2 is
   narrower (verify). Either way the sign-out form in the header line (QR-24) and the sign-in form's layout may need
   the "one or two lines" of own CSS. Then the rule becomes "Pico plus a little own CSS", and the design must say where
   that CSS lives so it does not turn into a second approach.
5. **Upgrade drift** - `minor`. Classless defaults can change between minor versions. The exact pin, which the
   alternative already counts, covers this.
6. Claims checked: about 70 kB minified and about 10 kB gzipped is plausible. "No meaning added by `<small>` muting"
   matches S-04.03.06. Label-enclosed fields (S-04.03.07) are styled correctly by Pico. Reversal cost "low" holds.

#### Alternative b: Mantine, default theme

1. **The CSP analysis is incomplete and partly wrong** (QR-20) - `serious`. (i) `MantineProvider` renders a `<style>`
   element with theme CSS variables. Under `style-src 'self'` that element is blocked whether React or HTML creates it,
   so a nonce or `'unsafe-inline'` is needed. The alternative does not consider `withCssVariables={false}`, which may
   remove that element when the default theme's variables are already in `styles.css` (verify). (ii) It says a nonce
   through `getStyleNonce` covers the component `style` attributes. Under CSP3, nonces never cover `style` attributes.
   In a client-rendered app they are set through the CSSOM and are not blocked anyway, but in any server-rendered HTML
   they would be blocked even with a nonce. (iii) A per-response nonce for a single-page app means templating
   `index.html` on every request and passing the nonce to the bundle, which is work the cost section does not count.
   The fallback, `style-src 'unsafe-inline'`, is the weakening that QR-20 says needs a justification.
2. **Library markup and behaviour differ from legacy** (S-04.03.07, S-01.\*, QR-12) - `serious`. Legacy's labels
   enclose their fields. Mantine uses `<label for>` with wrapper `div`s, which works with `getByLabel` but is a
   structural change. `PasswordInput` adds a show/hide control, so the alternative bans it. Each further component
   (`Alert`'s `role="alert"`, `ColorSchemeScript`'s inline script, `AppShell`'s landmarks) has to be checked against
   "no live regions or roles". The lint rule in the alternative forbids `style` and `styles` props but not these
   components, so the "no `Alert` and no `PasswordInput`" rule is held only by memory.
3. **Economy** - `serious`. Mantine brings two runtime dependencies, a provider, a jsdom `matchMedia` stub in every
   component test, and about 25 kB of gzipped CSS plus component JavaScript, to style four or five pages of plain
   forms and one table. The alternative then has to forbid several of the library's features to keep parity. A
   library chosen and then mostly fenced off strains "build only what is asked".
4. **Over-sized for the job; newcomer cost** - `minor`. A newcomer learns Mantine's props and the list of banned
   components. The documentation is good.
5. **Major-version churn** - `minor`. v6 to v7 replaced the styling engine, and the next major may again need React
   changes. The pin covers it, but each upgrade is a project of its own.
6. Claims checked: "MUI's Emotion injects runtime `<style>` and needs a nonce" is correct. "Mantine v7 ships a prebuilt
   stylesheet" is correct. The page count is "six pages" here and four or five elsewhere, which is inconsistent. The
   reversal cost ("moderate") is fair. The "no images" claim holds: Mantine's icons are inline SVG from React, not
   image requests.

#### Alternative c: one small hand-written stylesheet

1. **Close to recreating legacy's look** (appearance constraint, S-04.03.06) - `serious`. Its vocabulary is `.full`
   (bold plus colour), `.message.error` and `.message.ok` (red and green boxes) and `.note` (smaller, muted). Those are
   exactly legacy's four `style.css:12-15` rules as S-04.03.06 describes them ("Full" red and bold, errors red,
   confirmations green, notes small and grey). A new palette and frame do not obviously make this "not recreating
   legacy's look". A reviewer could fairly read it as legacy's look restated. The alternative never addresses this.
2. **Economy, hand-written work** (economy rule) - `minor`. The appearance constraint explicitly allows "one small
   stylesheet", so this is a permitted choice, not a breach. But focus rings, a narrow-screen table, and form and
   disabled states are owned by the project with no tests. The alternative's own signal for reconsidering, growth past
   about 200 lines, is not enforced.
3. **Drift detection claim is wrong** (QR-20) - `minor`. It says a `style=` attribute added later "shows as a CSP
   violation in the browser console during E2E". React applies `style` through the CSSOM, which CSP does not block, so
   no violation appears. Only the `react/forbid-dom-props` lint rule holds this (that rule exists and works as
   described), and that is enough if it is actually configured.
4. **Favicon handling** (QR-23) - `minor`. Shipping an SVG favicon adds an image where "no images" was the claim. Not
   shipping one leaves the browser's automatic `/favicon.ico` request. Headless Chromium usually skips that request,
   and the single-page app's fallback may answer it with `index.html` (200). The record must pick one, and the QR-23
   test should not depend on how the browser handles favicons.
5. **Quality and contrast untested** (QR-12) - `minor`. The colours are hand-picked and no story requires an axe
   check. Contrast is likely fine but not shown.
6. Claims checked: a strict CSP (`style-src 'self'`, `img-src 'self'`, `font-src 'none'`) is achievable. Vite extracts
   one hashed CSS file in production. The size (about 3 kB) and the half-day build are plausible. The reversal cost
   holds.

#### Worst finding per alternative

- a (Pico classless): `serious`: its classless layout rules target `body > header/main/footer`, which a React root
  `div` breaks, so it needs own CSS or a Sass rebuild that it did not count.
- b (Mantine): `serious`: a strict CSP is not reached as described. The provider's `<style>` needs a nonce or
  `'unsafe-inline'`, the nonce claim about `style` attributes is wrong, and per-request nonce templating is uncounted.
- c (hand-written): `serious`: its class vocabulary (red bold "Full", red and green messages, small grey notes)
  restates legacy's `style.css` look, which strains "do not recreate legacy's look".

## Appendix C: how the attack's findings on the chosen alternative are handled

- **`body > header/main/footer` against a React root `div`: adopted.** React renders and hydrates the whole document
  (DR-02), so the body's children are `header`, `main` and `footer`.
- **Import through Vite: adopted.** The stylesheet is linked from the document as a static file served from the
  application's origin. Its path is fixed by the build, and QR-23's test covers it.
- **Spike S1: confirmed.** Pico classless is served from the application's origin under `style-src 'self'` and applies to
  `body > main` with the whole document hydrated.
- **Design attack F14 (reviewer): adopted.** One small site icon, made for this application, is served at `/favicon.ico` (the browser's default icon address), and every page links it there. The QR-23 test requests it explicitly.

## Change log

- Created in the design pull request.
- Design review round 1 (before approval): the spike citation now names S4 as well as S1, since the pages are rendered by React Router.
- After approval: status line updated to record the operator's approval.
- After approval (W7, PR #158): Appendix C, F14 - the icon is served at `/favicon.ico` only, not also under `/assets/`; a second copy there protected nothing more (A30 unchanged). Logged in `docs/design-changes.md`.
