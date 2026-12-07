// ci/check-exception-approvals.py: an exception (e2e/parity-exceptions.yaml) or a pending allowance
// (e2e/pending-allowed.yaml) counts only with the reviewer's APPROVED review of the entry, in this repository
// (findings #187 and #191 item 18). GitHub's answers come from a fixture file; each case breaks one rule.
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

const script = path.resolve("ci/check-exception-approvals.py");
const REVIEWER = "reviewer-bot[bot]";
const AGENT = "runner-bot[bot]";
const EXC = "specs/F-09.01-x.spec.ts :: [S-09.01.01] A story › differs @new-only";
const PEND = "pending/F-09.01-x.spec.ts :: [S-09.01.01] A story › waits";

const excYaml = (approval: string, reason = "the new behaviour") =>
  `exceptions:\n  - test: "${EXC}"\n    kind: approved-change\n    difference: D-01\n    reason: ${reason}\n    approval: ${approval}\n`;
const pendYaml = (approval: string, reason = "waits for the owner") =>
  `pending:\n  - test: "${PEND}"\n    reason: ${reason}\n    approval: ${approval}\n`;
const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64");

/** GitHub's answers for review `rid` on pull request `pr` of `repo`, which adds `file` as `content`. */
function answers(repo: string, pr: number, rid: number, file: string, content: string, review: { login?: string; state?: string } = {}) {
  return {
    [`repos/${repo}/pulls/${pr}/reviews/${rid}`]: { user: { login: review.login ?? REVIEWER }, state: review.state ?? "APPROVED", commit_id: "c0ffee" },
    [`repos/${repo}/pulls/${pr}/files?per_page=100`]: [{ filename: file, patch: content.split("\n").map((l) => `+${l}`).join("\n") }],
    [`repos/${repo}/contents/${file}?ref=c0ffee`]: { content: b64(content) },
  };
}

function check(files: Record<string, string>, fixture: object, env: Record<string, string> = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), "approvals-"));
  mkdirSync(path.join(dir, "e2e"));
  for (const [f, c] of Object.entries(files)) writeFileSync(path.join(dir, f), c);
  writeFileSync(path.join(dir, "fixture.json"), JSON.stringify(fixture));
  const r = spawnSync("uv", ["run", "--quiet", script, ...Object.keys(files)], {
    cwd: dir, encoding: "utf8",
    env: { ...process.env, GITHUB_REPOSITORY: "o/app", REVIEWER_LOGINS: REVIEWER, AGENT_LOGINS: AGENT,
      GH_API_FIXTURE: path.join(dir, "fixture.json"), ...env },
  });
  return { status: r.status, out: `${r.stdout}${r.stderr}` };
}

const URL_HERE = "https://github.com/o/app/pull/5#pullrequestreview-50";
const URL_ELSEWHERE = "https://github.com/someone/fork/pull/5#pullrequestreview-50";
const EXC_FILE = "e2e/parity-exceptions.yaml";
const PEND_FILE = "e2e/pending-allowed.yaml";

describe("exception and pending approvals", () => {
  it("accepts an exception approved by the reviewer on a pull request of this repository that adds it", () => {
    expect(check({ [EXC_FILE]: excYaml(URL_HERE) }, answers("o/app", 5, 50, EXC_FILE, excYaml(URL_HERE))).status).toBe(0);
  });

  it("refuses an approval URL naming another repository, even where that repository holds a matching approval", () => {
    const r = check({ [EXC_FILE]: excYaml(URL_ELSEWHERE) }, answers("someone/fork", 5, 50, EXC_FILE, excYaml(URL_ELSEWHERE)));
    expect(r.status).toBe(1);
    expect(r.out).toContain("not in this repository (o/app)");
    const p = check({ [PEND_FILE]: pendYaml(URL_ELSEWHERE) }, answers("someone/fork", 5, 50, PEND_FILE, pendYaml(URL_ELSEWHERE)));
    expect(p.status).toBe(1);
    expect(p.out).toContain("not in this repository (o/app)");
  });

  it("refuses to run without GITHUB_REPOSITORY", () => {
    expect(check({ [EXC_FILE]: excYaml(URL_HERE) }, answers("o/app", 5, 50, EXC_FILE, excYaml(URL_HERE)), { GITHUB_REPOSITORY: "" }).status).toBe(1);
  });

  it("refuses an exception whose review is by a login outside REVIEWER_LOGINS, or not APPROVED", () => {
    expect(check({ [EXC_FILE]: excYaml(URL_HERE) }, answers("o/app", 5, 50, EXC_FILE, excYaml(URL_HERE), { login: AGENT })).status).toBe(1);
    expect(check({ [EXC_FILE]: excYaml(URL_HERE) }, answers("o/app", 5, 50, EXC_FILE, excYaml(URL_HERE), { state: "COMMENTED" })).status).toBe(1);
  });

  it("refuses an exception changed after the reviewed commit", () => {
    const r = check({ [EXC_FILE]: excYaml(URL_HERE, "another reason") }, answers("o/app", 5, 50, EXC_FILE, excYaml(URL_HERE)));
    expect(r.status).toBe(1);
    expect(r.out).toContain("the reviewed commit has no entry");
  });

  it("accepts a pending allowance approved by the reviewer on a pull request of this repository that adds it", () => {
    expect(check({ [PEND_FILE]: pendYaml(URL_HERE) }, answers("o/app", 5, 50, PEND_FILE, pendYaml(URL_HERE))).status).toBe(0);
  });

  it("refuses a pending allowance that is not the reviewer's approval of it", () => {
    // by the author
    expect(check({ [PEND_FILE]: pendYaml(URL_HERE) }, answers("o/app", 5, 50, PEND_FILE, pendYaml(URL_HERE), { login: AGENT })).status).toBe(1);
    // no review URL
    expect(check({ [PEND_FILE]: pendYaml("pending") }, {}).status).toBe(1);
    // the reviewed pull request does not add it
    expect(check({ [PEND_FILE]: pendYaml(URL_HERE) }, answers("o/app", 5, 50, PEND_FILE, "pending: []\n")).status).toBe(1);
    // its reason changed after the review
    expect(check({ [PEND_FILE]: pendYaml(URL_HERE, "another reason") }, answers("o/app", 5, 50, PEND_FILE, pendYaml(URL_HERE))).status).toBe(1);
  });

  it("treats a missing allow-list as nothing to check, beside an exceptions file that is still checked", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "approvals-"));
    mkdirSync(path.join(dir, "e2e"));
    writeFileSync(path.join(dir, EXC_FILE), excYaml(URL_HERE));
    writeFileSync(path.join(dir, "fixture.json"), JSON.stringify(answers("o/app", 5, 50, EXC_FILE, excYaml(URL_HERE))));
    const run = (fixture: string) => spawnSync("uv", ["run", "--quiet", script, EXC_FILE, PEND_FILE], {
      cwd: dir, encoding: "utf8",
      env: { ...process.env, GITHUB_REPOSITORY: "o/app", REVIEWER_LOGINS: REVIEWER, GH_API_FIXTURE: path.join(dir, fixture) },
    });
    const ok = run("fixture.json");
    expect(ok.status).toBe(0);
    expect(ok.stdout).toContain(`${PEND_FILE}: absent; no entries to check`);
    // the exceptions file is still checked: with no answers from GitHub its entry is refused
    writeFileSync(path.join(dir, "empty.json"), "{}");
    expect(run("empty.json").status).toBe(1);
  });

  it("refuses a file that holds both lists", () => {
    const both = `${excYaml(URL_HERE)}pending: []\n`;
    expect(check({ [EXC_FILE]: both }, answers("o/app", 5, 50, EXC_FILE, both)).status).toBe(1);
  });
});
