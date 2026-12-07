// ci/merge-check.mjs, rule 1 (the required checks on the head) and rules 5 and 6 (which files call for the reviewer's
// approval, and what a gate change may carry).
import { describe, expect, it } from "vitest";
// @ts-expect-error: a plain ES module with no type declarations
import { REQUIRED_CHECKS, besideGates, checkRunProblems, currentCheckRuns, needsReviewerApproval } from "../../ci/merge-check.mjs";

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

describe("merge check: a workflow run replaced on the same head", () => {
  const HEAD = "abcdef1234567890";
  const run = (name: string, id: number, suite: number, conclusion: string) =>
    ({ name, id, status: "completed", conclusion, check_suite: { id: suite } });
  const OLD = { id: 10, workflow_id: 7, check_suite_id: 100 };
  const NEW = { id: 11, workflow_id: 7, check_suite_id: 200 };
  // The older run was cancelled before its legacy matrix expanded, so its job is named "parity-legacy" and the newer
  // run's "parity-legacy (1)": the latest-by-name rule alone never replaces it.
  const cancelled = [...REQUIRED_CHECKS.map((n: string, i: number) => run(n, i + 1, 100, "cancelled")), run("parity-legacy", 50, 100, "cancelled")];
  const passed = [...REQUIRED_CHECKS.map((n: string, i: number) => run(n, i + 60, 200, "success")), run("parity-legacy (1)", 90, 200, "success")];

  it("drops the check runs of the replaced run and keeps the newest run's", () => {
    const kept = currentCheckRuns([...cancelled, ...passed], [OLD, NEW]);
    expect(kept.map((r: { name: string }) => r.name)).not.toContain("parity-legacy");
    expect(checkRunProblems(kept, HEAD).why).toEqual([]);
  });

  it("still refuses when the newest run is the cancelled one", () => {
    const kept = currentCheckRuns([...passed, ...cancelled], [{ ...OLD, check_suite_id: 200 }, { ...NEW, check_suite_id: 100 }]);
    expect(checkRunProblems(kept, HEAD).why).toContain("parity-legacy: cancelled");
  });

  it("keeps the newest run of each workflow, and check runs that belong to no workflow run", () => {
    const other = { id: 5, workflow_id: 8, check_suite_id: 300 };
    const foreign = run("external", 99, 400, "failure");
    const kept = currentCheckRuns([...cancelled, ...passed, run("docs", 95, 300, "failure"), foreign], [OLD, NEW, other]);
    expect(kept.map((r: { name: string }) => r.name)).toEqual(expect.arrayContaining(["docs", "external"]));
  });
});
