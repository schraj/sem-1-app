#!/usr/bin/env node
// After a scheduled run (the brief's "CI cost" rule 3): when it failed for a reason other than infrastructure, open
// (or comment on) one bug item "Scheduled parity run red at <sha>", naming the pull requests merged since the last
// passing scheduled run; merging stops until a whole-suite run passes. When it passed, close any open such item.
// Infrastructure failures (a failed step named "infra: …") open nothing: the next scheduled run decides.
// Env: GH_TOKEN, GITHUB_REPOSITORY, SHA, RUN_ID, LEGACY, PARITY, FULL (the jobs' results).
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';

const repo = process.env.GITHUB_REPOSITORY;
const gh = (...a) => execFileSync('gh', a, { encoding: 'utf8' });
const json = (...a) => JSON.parse(gh('api', ...a));
const TITLE = 'Scheduled parity run red at';
const say = (s) => { console.log(s); if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${s}\n`); };

const { SHA, RUN_ID, LEGACY, PARITY, FULL } = process.env;
const green = [LEGACY, PARITY, FULL].every((r) => r === 'success');
const runUrl = `https://github.com/${repo}/actions/runs/${RUN_ID}`;
const open = json(`repos/${repo}/issues?state=open&labels=bug&per_page=100`).filter((i) => i.title.startsWith(TITLE));

if (green) {
  for (const i of open) {
    gh('issue', 'comment', String(i.number), '-R', repo, '--body', `The scheduled whole-suite run passed at ${SHA.slice(0, 7)}: ${runUrl}. Merging may resume.`);
    gh('issue', 'close', String(i.number), '-R', repo);
  }
  say(`scheduled run green at ${SHA.slice(0, 7)}${open.length ? `; closed #${open.map((i) => i.number).join(', #')}` : ''}`);
  process.exit(0);
}

const jobs = json(`repos/${repo}/actions/runs/${RUN_ID}/jobs?per_page=100`).jobs;
const infra = jobs.flatMap((j) => (j.steps ?? []).filter((s) => s.conclusion === 'failure' && /^infra:/.test(s.name)).map((s) => `${j.name}: ${s.name}`));
if (infra.length) {
  say(`scheduled run failed on infrastructure (${infra.join('; ')}); not a test result, no item opened; the next scheduled run decides.`);
  process.exit(0);
}

const last = json(`repos/${repo}/actions/workflows/ci.yml/runs?event=schedule&branch=main&status=success&per_page=1`).workflow_runs[0];
const from = last?.head_sha;
let prs = [];
if (from) {
  const commits = json(`repos/${repo}/compare/${from}...${SHA}`).commits.map((c) => c.sha);
  const seen = new Map();
  for (const c of commits) for (const p of json(`repos/${repo}/commits/${c}/pulls`)) seen.set(p.number, p.title);
  prs = [...seen].map(([n, t]) => `- #${n} ${t}`);
}
const body = [
  `The scheduled whole-suite run failed at ${SHA}: ${runUrl}`,
  `Results: parity-legacy ${LEGACY}, parity ${PARITY}, e2e-full ${FULL}.`,
  '',
  `Merging stops until a whole-suite run passes; only the fix may merge, on a \`parity-full\` pass of its own head.`,
  '',
  from ? `Pull requests merged since the last passing scheduled run (${from.slice(0, 7)}):` : 'No earlier passing scheduled run.',
  ...(prs.length ? prs : from ? ['- none'] : []),
].join('\n');
if (open.length) {
  gh('issue', 'comment', String(open[0].number), '-R', repo, '--body', body);
  say(`scheduled run red; commented on #${open[0].number}`);
} else {
  const url = gh('issue', 'create', '-R', repo, '--title', `${TITLE} ${SHA.slice(0, 7)}`, '--label', 'bug', '--body', body).trim();
  say(`scheduled run red; opened ${url}`);
}
process.exit(1);
