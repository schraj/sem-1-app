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

  it("does not count a merge that only brings in a design change logged on the other line, and counts one that edits the design itself", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "design-check-"));
    const git = (...a: string[]) => execFileSync("git", a, { cwd: dir, encoding: "utf8" }).trim();
    git("init", "-q", "-b", "main");
    git("config", "user.email", "test@example.invalid");
    git("config", "user.name", "test");
    mkdirSync(path.join(dir, "docs/decisions"), { recursive: true });
    writeFileSync(path.join(dir, "docs/system-design.md"), "# Design\n");
    writeFileSync(path.join(dir, "docs/decisions/DR-01.md"), "# DR-01\n");
    git("add", "-A");
    git("commit", "-qm", "base");
    git("checkout", "-qb", "item");
    writeFileSync(path.join(dir, "docs/decisions/DR-01.md"), "# DR-01\n\nappendix\n");
    git("commit", "-qam", "Appendix");
    const itemSha = git("rev-parse", "--short=7", "HEAD");
    git("checkout", "-q", "main");
    writeFileSync(path.join(dir, "docs/system-design.md"), "# Design\n\nA1 changed\n");
    git("commit", "-qam", "A1");
    const mainSha = git("rev-parse", "--short=7", "HEAD");
    writeFileSync(path.join(dir, "docs/design-changes.md"), `# Design changes\n\n## 1. A1 (commit \`${mainSha}\`)\n\n- **Sections changed:** A1\n`);
    git("add", "-A");
    git("commit", "-qm", "Log A1");
    const mainHead = git("rev-parse", "HEAD");
    git("checkout", "-q", "item");
    git("merge", "-q", "--no-edit", "main");
    writeFileSync(path.join(dir, "docs/design-changes.md"), `# Design changes\n\n## 1. A1 (commit \`${mainSha}\`)\n\n- **Sections changed:** A1\n\n## 2. Appendix (commit \`${itemSha}\`)\n\n- **Sections changed:** DR-01\n`);
    git("commit", "-qam", "Log the appendix");
    const check = () => spawnSync("node", [script, "--base", mainHead, "--head", "HEAD"], { cwd: dir, encoding: "utf8" }).status;
    expect(check()).toBe(0);
    // A merge whose result differs from both parents in a design file is a design change of its own.
    git("checkout", "-q", "main");
    writeFileSync(path.join(dir, "docs/system-design.md"), "# Design\n\nA1 changed\n\nA2 on main\n");
    git("commit", "-qam", "A2");
    const main2 = git("rev-parse", "HEAD");
    git("checkout", "-q", "item");
    writeFileSync(path.join(dir, "docs/system-design.md"), "# Design\n\nA1 changed\n\nA2 on item\n");
    git("commit", "-qam", "A2 item");
    spawnSync("git", ["merge", "-q", "--no-edit", "main"], { cwd: dir });
    writeFileSync(path.join(dir, "docs/system-design.md"), "# Design\n\nA1 changed\n\nA2 resolved\n");
    git("commit", "-qam", "Resolve A2 by hand");
    const resolved = spawnSync("node", [script, "--base", main2, "--head", "HEAD"], { cwd: dir, encoding: "utf8" });
    expect(resolved.status).toBe(1);
    expect(resolved.stderr).toContain("Resolve A2 by hand");
  });

  it("counts a merge that drops a logged design change from the other line (as git merge -s ours does)", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "design-check-"));
    const git = (...a: string[]) => execFileSync("git", a, { cwd: dir, encoding: "utf8" }).trim();
    git("init", "-q", "-b", "main");
    git("config", "user.email", "test@example.invalid");
    git("config", "user.name", "test");
    mkdirSync(path.join(dir, "docs"));
    writeFileSync(path.join(dir, "docs/system-design.md"), "# Design\n\nA7 as approved\n");
    git("add", "-A");
    git("commit", "-qm", "base");
    git("checkout", "-qb", "item");
    writeFileSync(path.join(dir, "code.txt"), "code\n");
    git("add", "-A");
    git("commit", "-qm", "Code only");
    git("checkout", "-q", "main");
    writeFileSync(path.join(dir, "docs/system-design.md"), "# Design\n\nA7 changed\n");
    git("commit", "-qam", "A7");
    const a7 = git("rev-parse", "--short=7", "HEAD");
    writeFileSync(path.join(dir, "docs/design-changes.md"), `# Design changes\n\n## 1. A7 (commit \`${a7}\`)\n\n- **Sections changed:** A7\n`);
    git("add", "-A");
    git("commit", "-qm", "Log A7");
    const mainHead = git("rev-parse", "HEAD");
    git("checkout", "-q", "item");
    git("merge", "-q", "-s", "ours", "--no-edit", "-m", "Merge main, keeping ours", "main");
    const dropped = spawnSync("node", [script, "--base", mainHead, "--head", "HEAD"], { cwd: dir, encoding: "utf8" });
    expect(dropped.status).toBe(1);
    expect(dropped.stderr).toContain("Merge main, keeping ours");
  });
});
