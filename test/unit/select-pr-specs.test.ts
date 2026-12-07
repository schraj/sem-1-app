// ci/select-pr-specs.mjs: what a pull request runs with two tiers on (the smoke set, its changed specs, its `e2e:` line).
import { describe, expect, it } from "vitest";
// @ts-expect-error: a plain ES module with no type declarations
import { selectSpecs } from "../../ci/select-pr-specs.mjs";

// Playwright matches --grep against "<project> <file, relative to testDir> <titles>".
const runs = (pattern: string, line: string) => new RegExp(pattern).test(line);
const exists = (rel: string) => (rel === "sign-in" ? "dir" : rel === "sign-in/F-01.01-sign-in.spec.ts" ? "file" : false);

describe("pull-request tier selection", () => {
  it("is the smoke set alone when the pull request changes no spec and names nothing", () => {
    const s = selectSpecs({ testDir: "e2e", changed: ["server/app.ts"], body: "", exists });
    expect(s.pattern).toBe("@smoke");
    expect(s.errors).toEqual([]);
  });

  it("adds the spec files the pull request changes, and nothing for changed source files", () => {
    const s = selectSpecs({ testDir: "e2e", changed: ["e2e/sign-in/F-01.01-sign-in.spec.ts", "server/app.ts"], exists });
    expect(s.files).toEqual(["sign-in/F-01.01-sign-in.spec.ts"]);
    expect(runs(s.pattern, "new sign-in/F-01.01-sign-in.spec.ts signs in")).toBe(true);
    expect(runs(s.pattern, "new list/F-02.01-list.spec.ts lists seminars")).toBe(false);
    expect(runs(s.pattern, "new list/F-02.01-list.spec.ts the list loads @smoke")).toBe(true);
  });

  it("adds the folders, specs and ids named on the description's e2e: line", () => {
    const s = selectSpecs({ testDir: "e2e", body: "Text\ne2e: sign-in/ S-02.01, A11", exists });
    expect(s.paths).toEqual(["sign-in/"]);
    expect(s.ids).toEqual(["S-02.01", "A11"]);
    expect(runs(s.pattern, "new sign-in/F-01.02-sign-out.spec.ts signs out")).toBe(true);
    expect(runs(s.pattern, "new booking/F-03.01-booking.spec.ts S-02.01.03 books a place")).toBe(true);
    expect(runs(s.pattern, "new booking/F-03.01-booking.spec.ts A11 refuses a second booking")).toBe(true);
    expect(runs(s.pattern, "new booking/F-03.01-booking.spec.ts S-02.011 A110 other")).toBe(false);
  });

  it("refuses a token on the e2e: line that names no spec, folder or id", () => {
    const s = selectSpecs({ testDir: "e2e", body: "e2e: no-such-thing", exists });
    expect(s.errors).toHaveLength(1);
  });
});
