// The comparison (.agentic/skills/parity-e2e/scripts/parity.py compare) and the specs waiting in e2e/pending/
// (finding #187): a test only legacy ran, under pending/, passes the comparison only when the reviewer-approved
// allow-list names it. Each case writes a pair of JUnit reports and runs the comparison on them.
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

const script = path.resolve(".agentic/skills/parity-e2e/scripts/parity.py");
const PENDING = "[S-09.01.01] A story › waits for its feature";
const LIVE = "[S-09.01.02] Another story › runs on both";
const APPROVAL = "https://github.com/o/app/pull/5#pullrequestreview-50";

const junit = (cases: [file: string, title: string, failed?: boolean][]) =>
  `<testsuites><testsuite name="s">${cases
    .map(([f, t, failed]) => `<testcase classname="${f}" name="${t}">${failed ? "<failure message='x'/>" : ""}</testcase>`)
    .join("")}</testsuite></testsuites>`;

function compare(allowList: string | null, opts: { legacyFails?: boolean; exceptions?: string; noPending?: boolean } = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), "parity-pending-"));
  writeFileSync(path.join(dir, "legacy.xml"), junit([
    ["specs/F-09.01-x.spec.ts", LIVE],
    ...(opts.noPending ? [] : [["pending/F-09.01-x.spec.ts", PENDING, opts.legacyFails] as [string, string, boolean?]]),
  ]));
  writeFileSync(path.join(dir, "new.xml"), junit([["specs/F-09.01-x.spec.ts", LIVE]]));
  writeFileSync(path.join(dir, "exceptions.yaml"), opts.exceptions ?? "exceptions: []\n");
  const allowed = path.join(dir, "pending-allowed.yaml");
  if (allowList !== null) writeFileSync(allowed, allowList);
  const r = spawnSync("uv", ["run", "--quiet", script, "compare", "--result", `legacy=${dir}/legacy.xml`,
    "--result", `new=${dir}/new.xml`, "--baseline", "legacy", "--exceptions", `${dir}/exceptions.yaml`,
    "--pending-allowed", allowed], { cwd: dir, encoding: "utf8" });
  return { status: r.status, out: `${r.stdout}${r.stderr}` };
}

const entry = (test: string, extra = `    reason: waits for the owner's decision\n    approval: ${APPROVAL}\n`) =>
  `pending:\n  - test: "${test}"\n${extra}`;

describe("parity comparison: specs waiting in e2e/pending/", () => {
  it("fails a pending test when there is no allow-list", () => {
    const r = compare(null);
    expect(r.status).toBe(1);
    expect(r.out).toContain("**pending**");
    expect(r.out).not.toContain("Traceback");
  });

  it("passes with no allow-list file when no test is pending", () => {
    const r = compare(null, { noPending: true });
    expect(r.status).toBe(0);
    expect(r.out).toContain("1 parity · 0 pending");
  });

  it("fails a pending test the allow-list does not name", () => {
    expect(compare("pending: []\n").status).toBe(1);
    expect(compare(entry("pending/F-09.01-x.spec.ts :: [S-09.01.01] A story › another test")).status).toBe(1);
  });

  it("passes a pending test the allow-list names by its full title, and does not count it as preserved", () => {
    const r = compare(entry(`pending/F-09.01-x.spec.ts :: ${PENDING}`));
    expect(r.status).toBe(0);
    expect(r.out).toContain("1 pending");
    expect(r.out).toContain("pending, allowed: waits for the owner's decision");
  });

  it("still fails a pending test that fails on legacy, even when allowed", () => {
    expect(compare(entry(`pending/F-09.01-x.spec.ts :: ${PENDING}`), { legacyFails: true }).status).toBe(1);
  });

  it("fails an allow-list entry without a reason, without a review URL, or naming a test outside pending/", () => {
    const noReason = compare(entry(`pending/F-09.01-x.spec.ts :: ${PENDING}`, `    approval: ${APPROVAL}\n`));
    expect(noReason.status).toBe(1);
    expect(noReason.out).toContain("pending allow-list #1");
    expect(noReason.out).toContain("missing reason");
    expect(compare(entry(`pending/F-09.01-x.spec.ts :: ${PENDING}`, "    reason: r\n    approval: pending\n")).status).toBe(1);
    const outside = compare(entry(`specs/F-09.01-x.spec.ts :: ${LIVE}`));
    expect(outside.status).toBe(1);
    expect(outside.out).toContain("pending allow-list #1");
  });

  it("does not let an exception excuse a pending test: only the allow-list can", () => {
    const exceptions = `exceptions:\n  - test: "pending/F-09.01-x.spec.ts :: ${PENDING}"\n    kind: one-side-only\n` +
      `    difference: D-01\n    reason: legacy only\n    approval: ${APPROVAL}\n`;
    const r = compare("pending: []\n", { exceptions });
    expect(r.status).toBe(1);
    expect(r.out).toContain("**pending**");
    expect(r.out).toContain("Stale exceptions");
  });
});
