# Economy and fidelity (stage 9.6)

- **The reviewer:** `docs/economy-fidelity-claude.md`, at commit `fc32d232b2fa6c5aca0542e615b5f76f1af38118`.
- **Astra:** second reviewer unavailable: usage limit (`docs/second-reviewer-log.md`). This review had one reviewer.

Each finding is fixed or justified through an ordinary pull request; the outcome is recorded below as each merges.

| Finding | Severity | Outcome |
|---|---|---|
| 6.1 (departure): DR-12's test-only routes are not built; no new decision record or design-change entry; `TEST_ROUTES` gates nothing; COVERAGE cites tests through routes that do not exist | **high** | pending |
| 6.2 (departure): A21's error hook is not built: an unreachable or timed-out database after the settings read gives the 500 page, not the sentence | medium | pending |
| 6.3 (departure): A6's start-up warning (https site, no trusted proxy) is missing | medium | pending |
| 6.4 (departure): A8's README warning and §12's "clear an address" SQL are missing | medium | pending |
| 6.5 (departure): A31, A18 and §10/§12 E2E checks (console errors, CSP, no data requests, a header) are not built | medium | pending |
| 6.6 (departure): `frontend` render tests of §9/§10 are not built | low | pending |
| 6.7 (departure): §4 does not mention the redirect-Location middleware | low | pending |
| 4.1 (two ways): sign-in calls the session API in the route; sign-out goes through a pass-through domain `signOut` | medium | pending |
| 4.2 (two ways): PHP-trim regex defined twice (`signIn.server.ts:11`, `booking.server.ts:32`) | medium | pending |
| 4.3 (two ways): two database time-limit mechanisms and two timeout detectors | medium | pending |
| 4.4-4.12 (two ways): duplicated DB-sentence emission; three not-found answers; three title mechanisms and two document heads; form-value reading; mail-header parsing in spec and driver; zone derived in a route; argon2 parameters repeated in test support | low | pending |
| 3.2 (hand-written): hand-written IPv6 expansion where `ipaddr.js` (already in the tree) does it | medium | pending |
| 3.3 (hand-written): hand-made race timeout in the health check instead of pg's per-query `query_timeout` | medium | pending |
| 3.1, 3.4 (hand-written): date-name tables beside Luxon (partly justified); hand-written `escapeHtml` | low | pending |
| 1.1 (not asked): `TEST_ROUTES` flag with no effect | medium | pending |
| 1.2-1.7 (not asked): client-error mapping, asset 404, a test-only `trust` parameter, global Referrer-Policy, `MAX_ID`, `Mail.received`: each justified or trivial | low | pending |
| 5.5 (dead / layout): `e2e/pending/` still holds two spec files, so F-03.01 and F-03.02 each have two files | medium | pending |
| 5.1-5.3, 5.8, 5.9 (dead code): `settleFromNow`, `Regions.header`, the re-export in `entry.server.tsx`, work-item comments in drivers, stale README line | low | pending |
| 2.x (dependencies): every dependency is used and needed; `tsx` at run time is justified but undocumented | — | pending |
