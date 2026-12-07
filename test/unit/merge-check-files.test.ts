// ci/merge-check.mjs, rule 1 (the required checks on the head) and rules 5 and 6 (which files call for the reviewer's
// approval, and what a gate change may carry).
import { describe, expect, it } from "vitest";
// @ts-expect-error: a plain ES module with no type declarations
import { REQUIRED_CHECKS, besideGates, checkRunProblems, needsReviewerApproval } from "../../ci/merge-check.mjs";

describe("merge check: files that need the reviewer", () => {
  it("asks for the reviewer's approval on a pull request that changes the pending allow-list, as for the exceptions file", () => {
    expect(needsReviewerApproval(["e2e/pending-allowed.yaml", "e2e/specs/F-03.01-booking.spec.ts"])).toBe(true);
    expect(needsReviewerApproval(["e2e/parity-exceptions.yaml"])).toBe(true);
    expect(needsReviewerApproval(["ci/design-change-check.mjs"])).toBe(true);
    expect(needsReviewerApproval(["app/routes/home.tsx", "e2e/specs/F-03.01-booking.spec.ts"])).toBe(false);
  });

  it("lets a gate change carry its tests, wiring and the former contract directory, and nothing else: not the pending allow-list", () => {
    expect(besideGates(["ci/select-pr-specs.mjs", "test/unit/x.test.ts", ".agent/contract.yaml", "package.json"])).toEqual([]);
    expect(besideGates([".agentic/VERSION", "e2e/pending-allowed.yaml", "e2e/parity-exceptions.yaml", "e2e/specs/F-03.01-booking.spec.ts", "docs/x.md"]))
      .toEqual(["e2e/pending-allowed.yaml", "e2e/parity-exceptions.yaml", "e2e/specs/F-03.01-booking.spec.ts", "docs/x.md"]);
  });
});

describe("merge check: required checks on the head commit", () => {
  const HEAD = "abcdef1234567890";
  const pass = (name: string, id = 1) => ({ name, id, status: "completed", conclusion: "success" });

  it("requires exactly backend, frontend, lint, e2e, parity and design-changes (no evidence gate)", () => {
    expect(REQUIRED_CHECKS).toEqual(["backend", "frontend", "lint", "e2e", "parity", "design-changes"]);
  });

  it("lets every required check passing through", () => {
    expect(checkRunProblems(REQUIRED_CHECKS.map((n: string) => pass(n)), HEAD).why).toEqual([]);
  });

  it("refuses each required check that has no run on the head", () => {
    for (const missing of REQUIRED_CHECKS) {
      const runs = REQUIRED_CHECKS.filter((n: string) => n !== missing).map((n: string) => pass(n));
      expect(checkRunProblems(runs, HEAD).why).toEqual([`${missing}: no run on the head commit abcdef1 (required)`]);
    }
  });

  it("reads the latest run of a name: a later failure refuses, a later pass clears", () => {
    const failed = { name: "parity", id: 2, status: "completed", conclusion: "failure" };
    const base = REQUIRED_CHECKS.filter((n: string) => n !== "parity").map((n: string) => pass(n));
    expect(checkRunProblems([...base, pass("parity", 1), failed], HEAD).why).toContain("parity: failure (required)");
    expect(checkRunProblems([...base, failed, pass("parity", 3)], HEAD).why).toEqual([]);
  });
});
