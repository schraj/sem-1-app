#!/usr/bin/env node
// Which E2E jobs a run of .github/workflows/ci.yml starts, and whether the ones it started passed (the ci-pipeline skill,
// "Two tiers"). One switch: the repository variable E2E_TIERS. Node's standard library only.
//
//   off (unset, or anything but `on`; the default): the whole suite, sharded (`e2e-full`), on every event.
//   on: a pull request runs `e2e-smoke` (the smoke set, the tests its contract cites, the spec files it changes), or
//       `e2e-full` instead with the label `e2e-full`, `parity` or `parity-full`; every other event runs `e2e-full`; on main the
//       alarm (`main-red`) opens or closes the red-main item, and every pull request checks that main is not red.
//
//   node ci/e2e-plan.mjs           the plan: key=value lines to $GITHUB_OUTPUT (stdout when unset)
//   node ci/e2e-plan.mjs --gate    exit 1 unless every E2E job the plan started succeeded (the `e2e` job)
//
// Plan inputs (env): E2E_TIERS, EVENT, REF, LABELS (JSON list of the pull request's labels), CHANGED (the pull
// request's changed paths, one per line), E2E_DIR, E2E_SHARDS, LEGACY_SHARDS.
// Gate inputs (env): PLAN_RESULT, PLAN_SMOKE, PLAN_FULL, SMOKE_RESULT, FULL_RESULT (the `needs` results).
import { appendFileSync, existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const FULL_LABELS = ['e2e-full', 'parity', 'parity-full'];
export const LEGACY_LABELS = ['parity', 'parity-full'];

const range = (n) => Array.from({ length: n }, (_, i) => i + 1);
const count = (v, dflt) => { const n = Number(v ?? dflt); return Number.isInteger(n) && n >= 1 && n <= 32 ? n : NaN; };

/** Where the suite lives, relative to the repository root, from E2E_DIR ('.' or a folder). */
export function e2eRoot(e2eDir) {
  const d = (e2eDir ?? '.').trim().replace(/^\.\/?/, '').replace(/\/+$/, '');
  return d ? `${d}/` : '';
}

const SPEC_RE = /\.spec\.[cm]?[jt]s$/;
const isSpec = (f) => SPEC_RE.test(f) && (f.startsWith('e2e/specs/') || f.startsWith('e2e/pending/'));

/** Every .ts file under e2e/ (paths relative to `root`), for the import graph. */
export function suiteFiles(rootDir) {
  const out = [];
  const walk = (rel) => {
    const abs = path.join(rootDir, rel);
    if (!existsSync(abs)) return;
    for (const name of readdirSync(abs)) {
      const r = `${rel}/${name}`;
      if (name === 'node_modules' || name === 'fixtures' && rel === 'e2e/lint') continue;
      if (statSync(path.join(rootDir, r)).isDirectory()) walk(r);
      else if (/\.[cm]?[jt]sx?$/.test(name)) out.push(r);
    }
  };
  walk('e2e');
  return out;
}

/** The spec files that import (directly or not) any of `changed` (paths relative to the suite's root). */
export function specsImporting(changed, files, read) {
  const resolve = (from, spec) => {
    const base = path.posix.normalize(path.posix.join(path.posix.dirname(from), spec));
    return [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`].find((c) => files.includes(c));
  };
  const deps = new Map(files.map((f) => [f, [...read(f).matchAll(/(?:from|import)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g)]
    .map((m) => resolve(f, m[1])).filter(Boolean)]));
  const hit = new Set(changed);
  for (let grew = true; grew;) {
    grew = false;
    for (const [f, ds] of deps) if (!hit.has(f) && ds.some((d) => hit.has(d))) { hit.add(f); grew = true; }
  }
  return files.filter((f) => isSpec(f) && hit.has(f));
}

/**
 * When the legacy suite runs (the brief's "CI cost" rule 2): the whole suite on a schedule (when main has moved), by
 * hand, with the label `parity`/`parity-full`, and on a pull request when main has no legacy report to compare with
 * yet; on a pull request that changes anything under e2e/, the spec files it changes and the spec files that import
 * what it changes ('changed'), or the whole suite when what changed is the suite's configuration; otherwise 'none'.
 */
export function legacyPlan({ event, labels = [], changed = [], root = '', baseline = '', importers = () => [] }) {
  if (event === 'schedule' || event === 'workflow_dispatch') return { legacy: 'all', specs: [] };
  if (event !== 'pull_request') return { legacy: 'none', specs: [] };
  if (labels.some((l) => LEGACY_LABELS.includes(l)) || !baseline) return { legacy: 'all', specs: [] };
  const suite = changed.filter((f) => f.startsWith(`${root}e2e/`) || f === `${root}playwright.config.ts`)
    .map((f) => f.slice(root.length));
  if (!suite.length) return { legacy: 'none', specs: [] };
  const config = suite.filter((f) => f === 'playwright.config.ts' || f === 'e2e/targets.json');
  if (config.length) return { legacy: 'all', specs: [] };
  const specs = [...new Set([...suite.filter(isSpec), ...importers(suite.filter((f) => !isSpec(f)))])].sort();
  if (!specs.length) return { legacy: 'none', specs: [] };
  return { legacy: 'changed', specs };
}

/** The plan. `tiers`: the variable's value; `labels`: the pull request's label names. */
export function e2ePlan({ tiers, event, ref, labels = [], changed = [], e2eDir = '.', shards = 2, legacyShards = 2,
  baseline = '', sha = '', lastScheduledSha = '', importers = () => [] }) {
  const on = (tiers ?? '').trim() === 'on';
  const pr = event === 'pull_request';
  // The hourly run does nothing when main has not moved since the last scheduled run that passed.
  const idle = event === 'schedule' && !!sha && sha === lastScheduledSha;
  const fullLabel = labels.some((l) => FULL_LABELS.includes(l));
  const full = !idle && (!on || !pr || fullLabel);
  const lp = idle ? { legacy: 'none', specs: [] } : legacyPlan({ event, labels, changed, root: e2eRoot(e2eDir), baseline, importers });
  const nShards = count(shards, 2), nLegacy = count(legacyShards, 2);
  if (Number.isNaN(nShards) || Number.isNaN(nLegacy)) throw new Error('E2E_SHARDS and LEGACY_SHARDS must be whole numbers from 1 to 32');
  return {
    tiers: on,
    smoke: on && pr && !fullLabel,          // the whole suite covers the smoke set: never run both (one suite per event)
    full,
    mainRed: on && !pr && ref === 'refs/heads/main',
    checkMain: on && pr,
    shards: range(nShards),
    legacy: lp.legacy,
    legacySpecs: lp.specs,
    legacyShards: lp.legacy === 'all' ? range(nLegacy) : [1],
    idle,
    baseline,
  };
}

/** One line for the run's summary page. */
export function describe(p) {
  if (p.idle) return 'Scheduled run: main has not moved since the last scheduled run that passed; nothing to do.';
  const legacy = { all: '; the legacy suite runs', changed: `; the legacy suite runs the ${p.legacySpecs.length} changed spec file(s)`, none: '' }[p.legacy];
  if (!p.tiers) return `E2E: the whole suite in ${p.shards.length} shard(s) (two tiers off, the default)${legacy}.`;
  if (p.smoke) return `E2E: two tiers on; the smoke set and this pull request's tests; main must not be red${legacy}.`;
  if (p.checkMain) return `E2E: two tiers on; the whole suite (label) in ${p.shards.length} shard(s); main must not be red${legacy}.`;
  return `E2E: two tiers on; the whole suite in ${p.shards.length} shard(s)${p.mainRed ? '; the red-main item is opened or closed from it' : ''}${legacy}.`;
}

/** The `e2e` job's verdict: every E2E job the plan started succeeded. Returns a list of reasons it did not. */
export function gateVerdict({ planResult, smoke, full, smokeResult, fullResult }) {
  if (planResult !== 'success') return [`e2e-plan: ${planResult || 'did not run'}`];
  const why = [];
  if (smoke === 'true' && smokeResult !== 'success') why.push(`e2e-smoke: ${smokeResult || 'did not run'}`);
  if (full === 'true' && fullResult !== 'success') why.push(`e2e-full: ${fullResult || 'did not run'}`);
  if (smoke !== 'true' && full !== 'true') why.push('the plan started no E2E job');
  return why;
}

export function parseLabels(s) {
  try { const v = JSON.parse(s || '[]'); return Array.isArray(v) ? v.filter((l) => typeof l === 'string') : []; } catch { return []; }
}

function main(argv, env) {
  if (argv.includes('--gate')) {
    const why = gateVerdict({ planResult: env.PLAN_RESULT, smoke: env.PLAN_SMOKE, full: env.PLAN_FULL,
      smokeResult: env.SMOKE_RESULT, fullResult: env.FULL_RESULT });
    for (const w of why) console.error(`e2e: ${w}`);
    if (!why.length) console.error('e2e: every E2E job this run planned has passed');
    return why.length ? 1 : 0;
  }
  const rootDir = path.resolve(env.E2E_DIR ?? '.');
  const importers = (changedFiles) => {
    const files = suiteFiles(rootDir);
    return specsImporting(changedFiles, files, (f) => readFileSync(path.join(rootDir, f), 'utf8'));
  };
  const p = e2ePlan({ tiers: env.E2E_TIERS, event: env.EVENT, ref: env.REF, labels: parseLabels(env.LABELS),
    changed: (env.CHANGED ?? '').split('\n').map((l) => l.trim()).filter(Boolean),
    e2eDir: env.E2E_DIR, shards: env.E2E_SHARDS, legacyShards: env.LEGACY_SHARDS,
    baseline: env.BASELINE_RUN ?? '', sha: env.SHA ?? '', lastScheduledSha: env.LAST_SCHEDULED_SHA ?? '', importers });
  const out = [
    `tiers=${p.tiers ? 'on' : 'off'}`, `smoke=${p.smoke}`, `full=${p.full}`, `main-red=${p.mainRed}`, `check-main=${p.checkMain}`,
    `shards=${JSON.stringify(p.shards)}`, `legacy=${p.legacy}`, `legacy-specs=${p.legacySpecs.join(' ')}`,
    `legacy-shards=${JSON.stringify(p.legacyShards)}`, `idle=${p.idle}`, `baseline=${p.baseline}`,
  ].join('\n') + '\n';
  if (env.GITHUB_OUTPUT) appendFileSync(env.GITHUB_OUTPUT, out); else process.stdout.write(out);
  if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, `${describe(p)}\n`);
  console.error(`e2e-plan: ${describe(p)}`);
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) process.exit(main(process.argv.slice(2), process.env));
