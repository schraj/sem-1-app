import { readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
// @ts-expect-error a plain ES module without types
import { lint } from "../../e2e/lint/spec-lint.mjs";

const FIXTURES = path.resolve("e2e/lint/fixtures");
type Finding = { rule: string };

/** One case per fixture: its title, and the fixture that breaks one rule (named by the rule it breaks). */
const CASES: Record<string, string> = {
  "fails the fixture that breaks R1-retries-config, on that rule only": "R1-retries-config",
  "fails the fixture that breaks R1-retries-describe, on that rule only": "R1-retries-describe",
  "fails the fixture that breaks R1-topass, on that rule only": "R1-topass",
  "fails the fixture that breaks R2-import, on that rule only": "R2-import",
  "fails the fixture that breaks R2-page-fixture, on that rule only": "R2-page-fixture",
  "fails the fixture that breaks R3-expect, on that rule only": "R3-expect",
  "fails the fixture that breaks R3-route, on that rule only": "R3-route",
  "fails the fixture that breaks R3-test-route-outside, on that rule only": "R3-test-route-outside",
  "fails the fixture that breaks R3-test-route-read, on that rule only": "R3-test-route-read",
  "fails the fixture that breaks R3-wait, on that rule only": "R3-wait",
  "fails the fixture that breaks R4-project, on that rule only": "R4-project",
  "fails the fixture that breaks R5-file-name, on that rule only": "R5-file-name",
  "fails the fixture that breaks R5-title, on that rule only": "R5-title",
  "fails the fixture that breaks R5-wrong-feature, on that rule only": "R5-wrong-feature",
  "fails the fixture that breaks R6-only, on that rule only": "R6-only",
  "fails the fixture that breaks R6-skip, on that rule only": "R6-skip",
};

describe("spec lint", () => {
  it("passes a suite that keeps every rule", () => {
    expect(lint(path.join(FIXTURES, "clean"))).toEqual([]);
  });

  it("has a case for every fixture", () => {
    expect(Object.values(CASES).sort()).toEqual(readdirSync(FIXTURES).filter((d) => d !== "clean").sort());
  });

  for (const [title, dir] of Object.entries(CASES)) {
    it(title, () => {
      const rules = new Set((lint(path.join(FIXTURES, dir)) as Finding[]).map((f) => f.rule.split("-")[0]));
      expect([...rules]).toEqual([dir.split("-")[0]]);
    });
  }

  it("passes the suite in this repository", () => {
    expect(lint(path.resolve("."))).toEqual([]);
  });
});
