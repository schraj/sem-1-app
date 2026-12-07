#!/usr/bin/env node
// After the operator's approval of the design, every commit that changes docs/system-design.md or a decision record
// must be named in an entry of docs/design-changes.md at the pull request's head (the brief, stage 9.5): the entry's
// heading names the commit by its short id (7 characters), and the entry has a line `- **Sections changed:** …` that
// names at least one section (`§10`, `section 10`, `10.2`, `10 ("title")`) or statement (`A12`) or decision record (`DR-07`). There
// is no exemption: a commit that changes the design is a design change.
// With REQUIRE_CLASSES=on (from the end of the part review), every entry must also have a reviewer's class.
//   node ci/design-change-check.mjs --base <sha> --head <sha>
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

const arg = (n, d) => { const i = process.argv.indexOf(n); return i >= 0 ? process.argv[i + 1] : d; };
const base = arg('--base'), head = arg('--head', 'HEAD');
if (!base) { console.error('usage: design-change-check.mjs --base <sha> --head <sha>'); process.exit(2); }
const git = (...a) => execFileSync('git', a, { encoding: 'utf8' });
const DESIGN = ['docs/system-design.md', 'docs/decisions'];

// A merge commit is not a design change of its own only when, for every design file it changes, it took one side's
// change cleanly: with B the merge base of its two parents P1 and P2 and M the result, M equals P2 while P1 equals B,
// or M equals P1 while P2 equals B, or all three agree. Such a merge only brings in changes made, and logged, on that
// line. Any other merge (a conflict resolved by hand, a side's change dropped as `-s ours` does, more than two
// parents) changes the design itself and needs its own entry.
const blob = (rev, file) => { try { return git('rev-parse', `${rev}:${file}`).trim(); } catch { return null; } };
function onlyBringsIn(sha) {
  const parents = git('log', '-1', '--format=%P', sha).trim().split(' ').filter(Boolean);
  if (parents.length !== 2) return false;
  const [p1, p2] = parents;
  const b = git('merge-base', p1, p2).trim();
  const files = new Set([p1, p2, b].flatMap((r) => git('diff', '--name-only', r, sha, '--', ...DESIGN).split('\n').filter(Boolean)));
  return [...files].every((f) => {
    const [m, x, y, base] = [blob(sha, f), blob(p1, f), blob(p2, f), blob(b, f)];
    return (m === y && x === base) || (m === x && y === base) || (m === x && x === y);
  });
}
// git log with a path hides a merge that matches its first parent there (a side's change dropped), so every merge in
// the range is examined as well.
const pathCommits = git('log', '--format=%H', `${base}..${head}`, '--', ...DESIGN).split('\n').filter(Boolean);
const merges = git('log', '--merges', '--format=%H', `${base}..${head}`).split('\n').filter(Boolean);
const commits = [...new Set([...pathCommits, ...merges])].filter((sha) => !onlyBringsIn(sha));
const log = existsSync('docs/design-changes.md') ? readFileSync('docs/design-changes.md', 'utf8') : '';
const entries = log.split(/^## /m).slice(1);
// A section is named as `§10`, `section 10`, `10.2`, or `10 ("its title")`; a statement as `A12`; a record as `DR-07`.
// A bare number is not enough ("a few, maybe 3 lines" names nothing).
const NAMES_A_PART = /(§\s*\d+|\bsections?\s+\d+|\b\d{1,2}(\.\d+)+\b|\b\d{1,2}\s+\(["“]|\bA\d+\b|\bDR-\d+\b)/;
const missing = [];
for (const sha of commits) {
  const msg = git('log', '-1', '--format=%B', sha);
  const short = sha.slice(0, 7);
  const entry = entries.find((e) => e.split('\n')[0].includes(short));
  if (!entry) { missing.push(`${short} ${msg.split('\n')[0]}: no entry's heading names it`); continue; }
  const changed = entry.match(/^- \*\*Sections changed:\*\*(.*)$/m);
  if (!changed || !NAMES_A_PART.test(changed[1])) missing.push(`${short} ${msg.split('\n')[0]}: its entry ("${entry.split('\n')[0]}") names no section, statement or decision record changed`);
}
let failed = false;
if (missing.length) {
  failed = true;
  console.error('design-changes: these commits change the design and are not logged as the brief asks:');
  for (const m of missing) console.error(`  ${m}`);
}
if ((process.env.REQUIRE_CLASSES ?? '') === 'on') {
  const unclassed = entries.filter((e) => !/\*\*Reviewer's class:\*\*\s*`(same|stronger|weaker)`/.test(e)).map((e) => e.split('\n')[0]);
  if (unclassed.length) { failed = true; console.error(`design-changes: entries without a reviewer's class: ${unclassed.join('; ')}`); }
}
console.error(failed ? 'design-changes: FAILED' : `design-changes: ${commits.length} design commit(s), each logged with the part it changes`);
process.exit(failed ? 1 : 0);
