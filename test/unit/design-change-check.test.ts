// ci/design-change-check.mjs (the design-change log, docs/design-changes.md): a commit that changes the design needs an entry naming the commit and the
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

  // With classes required: the class must be the reviewer's, shown in a review on GitHub. GitHub's answers come
  // from a fixture file; each case breaks one rule.
  const REVIEWER = "reviewer-bot[bot]";
  const AGENT = "runner-bot[bot]";
  const review = (login: string, body: string) => ({ user: { login }, state: "APPROVED", body });
  const FIXTURE = {
    "repos/o/app/pulls/5/reviews/50": review(REVIEWER, "Design-change entry 1 class: `same`."),
    "repos/o/app/pulls/6/reviews/60": review(AGENT, "Design-change entry 1 class: `same`."),
    "repos/o/app/pulls/7/reviews/70": review(REVIEWER, "Design-change entry 1 class: `stronger`."),
    "repos/other/app/pulls/5/reviews/50": review(REVIEWER, "Design-change entry 1 class: `same`."),
    // on the right pull request, "same" only in prose
    "repos/o/app/pulls/5/reviews/52": review(REVIEWER, "A9 and A10 have the same text on main and on the branch."),
    // the numbered form, for this entry and for another
    "repos/o/app/pulls/5/reviews/54": review(REVIEWER, "Design-change entry 1: same — nothing protected changes."),
    "repos/o/app/pulls/5/reviews/53": review(REVIEWER, "Design-change entry 2: same — nothing protected changes."),
    "repos/o/app/pulls/5/reviews/55": review(REVIEWER, "Design-change entry 2: same — x.\n\nClass: `same`, as before."),
    // a review by the reviewer on another pull request, stating the class
    "repos/o/app/pulls/8/reviews/80": review(REVIEWER, "Design-change entry 1 class: `same`."),
    "repos/o/app/pulls/5/commits?per_page=100": [{ sha: "0000000aaaa" }, { sha: "abc1234def5678" }],
    "repos/o/app/pulls/6/commits?per_page=100": [{ sha: "abc1234def5678" }],
    "repos/o/app/pulls/7/commits?per_page=100": [{ sha: "abc1234def5678" }],
    "repos/o/app/pulls/8/commits?per_page=100": [{ sha: "fff9999eee" }],
    // an older review on pull request 169 that gives `stronger` without numbering its classes, for the case below
    "repos/o/app/pulls/169/reviews/6220675589": review(REVIEWER, "- Design-change entry 7 (No test-only routes) class: `stronger`"),
    "repos/o/app/pulls/169/commits?per_page=100": [{ sha: "df6bb06aaaa" }, { sha: "91cfdf3bbbb" }],
  };
  function classed(classLine: string, env: Record<string, string> = {}, heading = "## 1. A change (commit `abc1234`)") {
    const dir = mkdtempSync(path.join(tmpdir(), "design-class-"));
    const git = (...a: string[]) => execFileSync("git", a, { cwd: dir, encoding: "utf8" }).trim();
    git("init", "-q");
    git("config", "user.email", "test@example.invalid");
    git("config", "user.name", "test");
    mkdirSync(path.join(dir, "docs"));
    writeFileSync(path.join(dir, "docs/design-changes.md"),
      `# Design changes\n\n${heading}\n\n- **Sections changed:** A1\n${classLine}\n- **Second reviewer's class:** unavailable.\n`);
    writeFileSync(path.join(dir, "fixture.json"), JSON.stringify(FIXTURE));
    git("add", "-A");
    git("commit", "-qm", "log");
    const r = spawnSync("node", [script, "--base", "HEAD", "--head", "HEAD"], {
      cwd: dir, encoding: "utf8",
      env: { ...process.env, REQUIRE_CLASSES: "on", GITHUB_REPOSITORY: "o/app", REVIEWER_LOGINS: REVIEWER,
        AGENT_LOGINS: AGENT, GH_API_FIXTURE: path.join(dir, "fixture.json"), ...env },
    });
    return { status: r.status, err: r.stderr };
  }

  it("passes a class that cites a review by the reviewer whose body gives that class, also across a wrapped line", () => {
    expect(classed("- **Reviewer's class:** `same` (reviewer, PR #5 review 50: nothing protected changes).").status).toBe(0);
    expect(classed("- **Reviewer's class:** `same` (reviewer,\n  PR #5 review 50: nothing protected changes).").status).toBe(0);
  });

  it("fails a pending class, or a class line that is missing", () => {
    expect(classed("- **Reviewer's class:** pending (the reviewer classes it on this PR)").status).toBe(1);
    expect(classed("- **Note:** none").status).toBe(1);
  });

  it("fails a class that cites no review", () => {
    const r = classed("- **Reviewer's class:** `same` (written by the author)");
    expect(r.status).toBe(1);
    expect(r.err).toContain("the class cites no review");
  });

  it("fails a class whose review is on a pull request that does not hold the entry's commit", () => {
    const r = classed("- **Reviewer's class:** `same` (PR #8 review 80)");
    expect(r.status).toBe(1);
    expect(r.err).toContain("PR #8 is not the pull request of this change");
  });

  it("fails a class whose heading names a commit outside the cited pull request beside one of its commits", () => {
    // a new commit (1234567) beside a commit of the reviewed pull request (abc1234): the old review is borrowed
    const r = classed("- **Reviewer's class:** `same` (PR #5 review 50)", {}, "## 1. A new change (commits `1234567`, `abc1234`)");
    expect(r.status).toBe(1);
    expect(r.err).toContain("1234567 named in the heading is not one of its commits");
    // a new commit named beside df6bb06 of pull request 169, citing that pull request's older review: refused
    const attack = classed("- **Reviewer's class:** `stronger` (written by the author; PR #169 review 6220675589)", {},
      "## 1. A new weakening (commits `1234567`, `df6bb06`)");
    expect(attack.status).toBe(1);
    expect(attack.err).toContain("1234567 named in the heading is not one of its commits");
    expect(classed("- **Reviewer's class:** `stronger` (PR #169 review 6220675589)", {}, "## 1. Routes (commits `df6bb06`, `91cfdf3`)").status).toBe(0);
    // every commit named is in the pull request: passes
    expect(classed("- **Reviewer's class:** `same` (PR #5 review 50)", {}, "## 1. A change (commits `0000000`, `abc1234`)").status).toBe(0);
  });

  it("fails a class whose entry heading names no commit", () => {
    const r = classed("- **Reviewer's class:** `same` (PR #5 review 50)", {}, "## 1. A change with no commit");
    expect(r.status).toBe(1);
    expect(r.err).toContain("the heading names no commit");
  });

  it("fails a class the cited review gives only in prose, not as a class statement", () => {
    const r = classed("- **Reviewer's class:** `same` (PR #5 review 52)");
    expect(r.status).toBe(1);
    expect(r.err).toContain("does not state the class `same` for entry 1");
  });

  it("passes a class stated in the numbered form for this entry, and fails one numbered for another entry", () => {
    expect(classed("- **Reviewer's class:** `same` (PR #5 review 54)").status).toBe(0);
    const other = classed("- **Reviewer's class:** `same` (PR #5 review 53)");
    expect(other.status).toBe(1);
    expect(other.err).toContain("does not state the class `same` for entry 1");
    // a review that numbers its classes is read by its numbers only
    expect(classed("- **Reviewer's class:** `same` (PR #5 review 55)").status).toBe(1);
  });

  it("fails a class whose review is by a login outside REVIEWER_LOGINS, even one in AGENT_LOGINS", () => {
    const r = classed("- **Reviewer's class:** `same` (PR #6 review 60)");
    expect(r.status).toBe(1);
    expect(r.err).toContain(`is by ${AGENT}`);
  });

  it("fails a class the cited review does not give", () => {
    const r = classed("- **Reviewer's class:** `same` (PR #7 review 70)");
    expect(r.status).toBe(1);
    expect(r.err).toContain("does not state the class `same` for entry 1");
  });

  it("fails a class whose review cannot be read in this repository", () => {
    const missing = classed("- **Reviewer's class:** `same` (PR #5 review 51)");
    expect(missing.status).toBe(1);
    expect(missing.err).toContain("PR #5 review 51 could not be read in o/app");
    const elsewhere = classed("- **Reviewer's class:** `same` (PR #5 review 50)", { GITHUB_REPOSITORY: "o/elsewhere" });
    expect(elsewhere.status).toBe(1);
    expect(elsewhere.err).toContain("could not be read in o/elsewhere");
  });

  it("fails every class when REVIEWER_LOGINS is empty or GITHUB_REPOSITORY is not set", () => {
    expect(classed("- **Reviewer's class:** `same` (PR #5 review 50)", { REVIEWER_LOGINS: "" }).status).toBe(1);
    expect(classed("- **Reviewer's class:** `same` (PR #5 review 50)", { GITHUB_REPOSITORY: "" }).status).toBe(1);
  });

  it("does not look classes up when classes are not required", () => {
    expect(classed("- **Reviewer's class:** pending", { REQUIRE_CLASSES: "" }).status).toBe(0);
  });
});
