# Economy and fidelity (stage 9.6)

- **The reviewer:** `economy-fidelity-claude.md` (in the knowledge base's `process-archive/app-main-9715217/docs/`), at commit `fc32d232b2fa6c5aca0542e615b5f76f1af38118`.
- **Astra:** second reviewer unavailable: usage limit (`docs/second-reviewer-log.md`). This review had one reviewer.

Each finding is fixed or justified through an ordinary pull request; the outcome is recorded below as each merges.

| Finding | Severity | Outcome |
|---|---|---|
| 6.1 (departure): DR-12's test-only routes are not built; no new decision record or design-change entry; `TEST_ROUTES` gates nothing; COVERAGE cites tests through routes that do not exist | **high** | fixed: PR #169, DR-14 replaces DR-12's routes; design-change entry 9 (`stronger`); accepted, review 6221186682 |
| 6.2 (departure): A21's error hook is not built: an unreachable or timed-out database after the settings read gives the 500 page, not the sentence | medium | fixed: PR #170, the error hook of §4 and S4; accepted, review 6220669302 |
| 6.3 (departure): A6's start-up warning (https site, no trusted proxy) is missing | medium | fixed: PR #167; accepted, review 6220342784 |
| 6.4 (departure): A8's README warning and §12's "clear an address" SQL are missing | medium | fixed: PR #167 (README warning, origin log, the SQL with its test); accepted, review 6220342784 |
| 6.5 (departure): A31, A18 and §10/§12 E2E checks (console errors, CSP, no data requests, a header) are not built | medium | fixed: PR #169 (A18 header test new-only with exception D-02; A31 check on both applications); accepted, review 6221186682 |
| 6.6 (departure): `frontend` render tests of §9/§10 are not built | low | fixed: PR #169 (§9/§10 say route components are held by HTML integration tests; entry 10, `same`); accepted, review 6221186682 |
| 6.7 (departure): §4 does not mention the redirect-Location middleware | low | fixed: PR #167 (§4; entry 7, `same`); accepted, review 6220342784 |
| 4.1 (two ways): sign-in calls the session API in the route; sign-out goes through a pass-through domain `signOut` | medium | fixed: PR #168 (routes change the session only through the session API; entry 8, `stronger`); accepted, review 6220388202 |
| 4.2 (two ways): PHP-trim regex defined twice (`signIn.server.ts:11`, `booking.server.ts:32`) | medium | fixed: PR #168 (one `phpTrim`); accepted, review 6220388202 |
| 4.3 (two ways): two database time-limit mechanisms and two timeout detectors | medium | fixed: PR #170 (one time-limit mechanism, one detector); accepted, review 6220669302 |
| 4.4-4.12 (two ways): duplicated DB-sentence emission; three not-found answers; three title mechanisms and two document heads; form-value reading; mail-header parsing in spec and driver; zone derived in a route; argon2 parameters repeated in test support | low | 4.4 fixed (PR #170); 4.5 resolved by 6.2; 4.6 justified in §6.1 (PR #169, entry 12); 4.7, 4.8, 4.11, 4.12 fixed (PR #173); 4.9 fixed (E2E bite PR); 4.10 not a finding |
| 3.2 (hand-written): hand-written IPv6 expansion where `ipaddr.js` (already in the tree) does it | medium | fixed: PR #168 (`ipaddr.js`); accepted, review 6220388202 |
| 3.3 (hand-written): hand-made race timeout in the health check instead of pg's per-query `query_timeout` | medium | fixed: PR #170 (pg's per-query limit); accepted, review 6220669302 |
| 3.1, 3.4 (hand-written): date-name tables beside Luxon (partly justified); hand-written `escapeHtml` | low | 3.1 justified (comment in `server/time/time.server.ts`, accepted, review 6220342784); 3.4 fixed (PR #173, `escape-html`) |
| 1.1 (not asked): `TEST_ROUTES` flag with no effect | medium | fixed: PR #169 (field removed) and gate PR #172 (the unread export); accepted, reviews 6221186682 and #172's |
| 1.2-1.7 (not asked): client-error mapping, asset 404, a test-only `trust` parameter, global Referrer-Policy, `MAX_ID`, `Mail.received`: each justified or trivial | low | 1.2, 1.3 justified in §6.1 (PR #169, entry 12, accepted); 1.4-1.6 justified (PR #167 body, accepted, review 6220342784); 1.7 fixed (PR #167) |
| 5.5 (dead / layout): `e2e/pending/` still holds two spec files, so F-03.01 and F-03.02 each have two files | medium | kept: the two pending files are the D-17 and D-19 legacy pins awaiting #160; listed in `docs/parity-final.md` and the final report |
| 5.1-5.3, 5.8, 5.9 (dead code): `settleFromNow`, `Regions.header`, the re-export in `entry.server.tsx`, work-item comments in drivers, stale README line | low | 5.1, 5.2, 5.8, 5.9 fixed (PR #167, accepted); 5.3 fixed (PR #173) |
| 2.x (dependencies): every dependency is used and needed; `tsx` at run time is justified but undocumented | — | 2.14 justified in the README (PR #167, accepted); every other dependency needed |
