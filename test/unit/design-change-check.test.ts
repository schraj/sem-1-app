// ci/design-change-check.mjs (stage 9.5): a commit that changes the design needs an entry naming the commit and the
// part it changes. Each case builds a throwaway repository with one design commit and runs the check on it.
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

const script = path.resolve("ci/design-change-check.mjs");

function run(sectionsLine: string | null, message = "Change the design") {
  const dir = mkdtempSync(path.join(tmpdir(), "design-check-"));
  const git = (...a: string[]) => execFileSync("git", a, { cwd: dir, encoding: "utf8" }).trim();
  git("init", "-q");
  git("config", "user.email", "test@example.invalid");
  git("config", "user.name", "test");
  mkdirSync(path.join(dir, "docs"));
  writeFileSync(path.join(dir, "docs/system-design.md"), "# Design\n");
  git("add", "-A");
  git("commit", "-qm", "base");
  const base = git("rev-parse", "HEAD");
  writeFileSync(path.join(dir, "docs/system-design.md"), "# Design\n\nchanged\n");
  git("commit", "-qam", message);
  const sha = git("rev-parse", "--short=7", "HEAD");
  if (sectionsLine !== null) {
    writeFileSync(path.join(dir, "docs/design-changes.md"), `# Design changes\n\n## 1. A change (commit \`${sha}\`)\n\n${sectionsLine}\n`);
    git("add", "-A");
    git("commit", "-qm", "Log the design change");
  }
  return spawnSync("node", [script, "--base", base, "--head", "HEAD"], { cwd: dir, encoding: "utf8" }).status;
}

describe("design-change check", () => {
  it("passes an entry that names the commit and a section, statement or record", () => {
    expect(run('- **Sections changed:** 10 ("Test strategy")')).toBe(0);
    expect(run("- **Sections changed:** §14")).toBe(0);
    expect(run("- **Sections changed:** statement A12")).toBe(0);
    expect(run("- **Sections changed:** DR-07")).toBe(0);
    expect(run("- **Sections changed:** 6.1")).toBe(0);
  });

  it("fails a design commit with no entry, even when its message claims an exemption", () => {
    expect(run(null)).toBe(1);
    expect(run(null, "Status line\n\nNot-a-design-change: only a status line")).toBe(1);
  });

  it("fails an entry whose sections line names no part (a bare number is not a section)", () => {
    expect(run("- **Sections changed:** a few, maybe 3 lines")).toBe(1);
    expect(run("- **Sections changed:** none")).toBe(1);
    expect(run("- some other line")).toBe(1);
  });
});
