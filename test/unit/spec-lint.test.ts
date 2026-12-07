import { readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
// @ts-expect-error a plain ES module without types
import { lint } from "../../e2e/lint/spec-lint.mjs";

const FIXTURES = path.resolve("e2e/lint/fixtures");
type Finding = { rule: string };

describe("spec lint", () => {
  it("passes a suite that keeps every rule", () => {
    expect(lint(path.join(FIXTURES, "clean"))).toEqual([]);
  });

  for (const dir of readdirSync(FIXTURES).filter((d) => d !== "clean")) {
    const rule = dir.split("-")[0]!;
    it(`fails the fixture that breaks ${dir}, on that rule only`, () => {
      const rules = new Set((lint(path.join(FIXTURES, dir)) as Finding[]).map((f) => f.rule.split("-")[0]));
      expect([...rules]).toEqual([rule]);
    });
  }

  it("passes the suite in this repository", () => {
    expect(lint(path.resolve("."))).toEqual([]);
  });
});
