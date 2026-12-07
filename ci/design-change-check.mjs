#!/usr/bin/env node
// After the operator's approval of the design, every commit that changes docs/system-design.md or a decision record
// must be named (by its short id, 7 characters) in docs/design-changes.md at the pull request's head. A commit whose
// message carries the line `Not-a-design-change: <reason>` (a status line, a link) is exempt, and the reviewer sees it.
// With REQUIRE_CLASSES=on (from the end of the part review), every entry must also have a reviewer's class.
//   node ci/design-change-check.mjs --base <sha> --head <sha>
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

const arg = (n, d) => { const i = process.argv.indexOf(n); return i >= 0 ? process.argv[i + 1] : d; };
const base = arg('--base'), head = arg('--head', 'HEAD');
if (!base) { console.error('usage: design-change-check.mjs --base <sha> --head <sha>'); process.exit(2); }
const git = (...a) => execFileSync('git', a, { encoding: 'utf8' });
const DESIGN = ['docs/system-design.md', 'docs/decisions'];

const commits = git('log', '--format=%H', `${base}..${head}`, '--', ...DESIGN).split('\n').filter(Boolean);
const log = existsSync('docs/design-changes.md') ? readFileSync('docs/design-changes.md', 'utf8') : '';
const missing = [];
for (const sha of commits) {
  const msg = git('log', '-1', '--format=%B', sha);
  if (/^Not-a-design-change:\s*\S/m.test(msg)) { console.error(`design-changes: ${sha.slice(0, 7)} exempt (${msg.match(/^Not-a-design-change:\s*(.*)$/m)[1]})`); continue; }
  if (!log.includes(sha.slice(0, 7))) missing.push(`${sha.slice(0, 7)} ${msg.split('\n')[0]}`);
}
let failed = false;
if (missing.length) {
  failed = true;
  console.error('design-changes: these commits change the design and docs/design-changes.md names none of them:');
  for (const m of missing) console.error(`  ${m}`);
}
if ((process.env.REQUIRE_CLASSES ?? '') === 'on') {
  const entries = log.split(/^## /m).slice(1);
  const unclassed = entries.filter((e) => !/\*\*Reviewer's class:\*\*\s*`(same|stronger|weaker)`/.test(e)).map((e) => e.split('\n')[0]);
  if (unclassed.length) { failed = true; console.error(`design-changes: entries without a reviewer's class: ${unclassed.join('; ')}`); }
}
console.error(failed ? 'design-changes: FAILED' : `design-changes: ${commits.length} design commit(s), each logged or exempt`);
process.exit(failed ? 1 : 0);
