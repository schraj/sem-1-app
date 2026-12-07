# Walkthrough check

On 2026-12-07 (04:08–04:12 UTC) a subagent that had seen neither the legacy application's code nor its requirements
ran walkthroughs A, B and C of `docs/domain-briefing.md` from the text alone, on a freshly reset local legacy
application, with a browser driven by Playwright (only localhost reachable). It read only the briefing, the two
scripts it names, the sign-ins file and the screenshots.

Result: **0 steps stuck, 0 steps different**, **3 places where it had to guess**, and 1 missing detail. All four
were corrected in the briefing:

| Where | What it reported | Correction |
|---|---|---|
| Getting ready, step 2 | Not said which directory to run `docs/briefing/…` from. | Added: run every command from the root of the `schraj/sem-1-app` clone. |
| A15 | The booking on the full seminar also sends a second confirmation mail; the text did not say so. | Added to A15. |
| A16 | "Go to the list" did not say how. | Now: click "Back to the list". |
| B3 | "Lower the number by one" works only if no other booking was made in between. | Now gives the number (`13` after a fresh reset) and the full address. |

It also remarked that same-day seminars are listed 15:00 before 13:30; A1 now says so (S-02.01.02).

Corrections made: 4.
