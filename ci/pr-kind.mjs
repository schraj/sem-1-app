#!/usr/bin/env node
// Whether a pull request needs a work item's contract: one that changes anything outside docs/, AGENTS.md, CLAUDE.md
// and FINAL-REPORT.md must change .agent/contract.yaml (the evidence gate then checks it); a documents-only pull
// request has none. Prints `contract=required|none` for $GITHUB_OUTPUT; exits 1 when a contract is required and the
// pull request does not change it.
//   node ci/pr-kind.mjs --base <sha> [--head HEAD]
import { execFileSync } from 'node:child_process';

const arg = (n, d) => { const i = process.argv.indexOf(n); return i >= 0 ? process.argv[i + 1] : d; };
const base = arg('--base'), head = arg('--head', 'HEAD');
if (!base) { console.error('usage: pr-kind.mjs --base <sha>'); process.exit(2); }
const changed = execFileSync('git', ['diff', '--name-only', `${base}...${head}`], { encoding: 'utf8' }).split('\n').filter(Boolean);
const docOnly = (f) => f.startsWith('docs/') || ['AGENTS.md', 'CLAUDE.md', 'FINAL-REPORT.md'].includes(f);
const code = changed.filter((f) => !docOnly(f));
if (!code.length) {
  console.log('contract=none');
  console.error('pr-kind: documents only; no contract needed');
  process.exit(0);
}
console.log('contract=required');
if (!changed.includes('.agent/contract.yaml')) {
  console.error(`pr-kind: this pull request changes ${code.length} file(s) outside the documents (${code.slice(0, 5).join(', ')}…) but not .agent/contract.yaml: a work item needs its contract`);
  process.exit(1);
}
console.error('pr-kind: code change with its contract');
