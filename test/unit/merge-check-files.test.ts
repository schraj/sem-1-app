// ci/merge-check.mjs, rules 5 and 6 (which files call for the reviewer's approval, and what a gate change may carry).
import { describe, expect, it } from "vitest";
// @ts-expect-error: a plain ES module with no type declarations
import { besideGates, needsReviewerApproval } from "../../ci/merge-check.mjs";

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
