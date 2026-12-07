#!/usr/bin/env node
// The spec lint: the rules of the parity suite that a machine can check (CLAUDE.md stage 7). Each rule is listed, with
// what it protects, in e2e/lint/README.md, and broken on purpose by one fixture in e2e/lint/fixtures/ (test:
// test/unit/spec-lint.test.ts).
//   node e2e/lint/spec-lint.mjs [--root <dir>]   checks <root>/e2e (default: the repository); exit 1 on any finding
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const FEATURE_FILE = /^F-(\d{2}\.\d{2})-[a-z0-9-]+\.spec\.ts$/;
const STORY_TITLE = /^\[S-(\d{2}\.\d{2})\.\d{2}\] \S/;

function files(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((n) => {
    const p = path.join(dir, n);
    return statSync(p).isDirectory() ? files(p) : [p];
  });
}

const parse = (file) => ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);

function walk(node, visit) {
  visit(node);
  ts.forEachChild(node, (c) => walk(c, visit));
}

const text = (n) => (n && (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) ? n.text : undefined);
/** `a.b.c(...)` → "a.b.c" */
function callee(call) {
  const parts = [];
  for (let e = call.expression; e;) {
    if (ts.isPropertyAccessExpression(e)) { parts.unshift(e.name.text); e = e.expression; }
    else if (ts.isIdentifier(e)) { parts.unshift(e.text); e = undefined; }
    else if (ts.isCallExpression(e)) { e = e.expression; }
    else e = undefined;
  }
  return parts.join('.');
}

/** The rules. Each returns findings `{ rule, file, line, message }`. */
export function lint(root) {
  const out = [];
  const at = (file, sf, node, rule, message) =>
    out.push({ rule, file: path.relative(root, file), line: sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1, message });

  const e2e = path.join(root, 'e2e');
  const specs = [...files(path.join(e2e, 'specs')), ...files(path.join(e2e, 'pending'))].filter((f) => f.endsWith('.ts'));
  const drivers = files(path.join(e2e, 'drivers')).filter((f) => f.endsWith('.ts'));
  const config = path.join(root, 'playwright.config.ts');

  // R1 no retries, anywhere in the suite or its configuration.
  for (const f of [...specs, ...drivers, path.join(e2e, 'fixtures.ts'), config].filter(existsSync)) {
    const sf = parse(f);
    walk(sf, (n) => {
      if (ts.isPropertyAssignment(n) && ts.isIdentifier(n.name) && n.name.text === 'retries') {
        const v = n.initializer;
        if (!(ts.isNumericLiteral(v) && v.text === '0')) at(f, sf, n, 'R1-no-retries', 'retries must be 0 on every target');
      }
      if (ts.isPropertyAccessExpression(n) && n.name.text === 'retry') at(f, sf, n, 'R1-no-retries', 'code may not depend on the retry count');
      if (ts.isCallExpression(n) && /(^|\.)toPass$/.test(callee(n))) at(f, sf, n, 'R1-no-retries', 'expect().toPass() retries an assertion');
    });
  }

  // R2 specs talk only to a driver.
  for (const f of specs) {
    const sf = parse(f);
    const base = path.basename(f);
    const m = FEATURE_FILE.exec(base);
    if (!m) at(f, sf, sf, 'R5-naming', `spec file ${base} must be named F-<feature id>-<words>.spec.ts`);
    walk(sf, (n) => {
      if (ts.isImportDeclaration(n)) {
        const from = text(n.moduleSpecifier);
        if (from !== '../fixtures') at(f, sf, n, 'R2-driver-only', `a spec imports only from ../fixtures, not ${from}`);
      }
      if (ts.isBindingElement(n) && ts.isObjectBindingPattern(n.parent) && ts.isParameter(n.parent.parent)) {
        const name = (n.propertyName ?? n.name).getText(sf);
        if (['page', 'context', 'browser', 'request'].includes(name)) at(f, sf, n, 'R2-driver-only', `a spec uses the driver, never the ${name} fixture`);
      }
      if (ts.isIdentifier(n) && n.text === 'project' && ts.isPropertyAccessExpression(n.parent)) at(f, sf, n, 'R4-no-target-branch', 'a spec never branches on the target');
      if (ts.isCallExpression(n)) {
        const c = callee(n);
        if (/^test\.describe(\.(serial|parallel|only|skip|fixme))?$/.test(c) && text(n.arguments[0]) !== undefined) {
          const title = text(n.arguments[0]);
          const s = STORY_TITLE.exec(title);
          if (!s) at(f, sf, n, 'R5-naming', `describe titles start with the story id: "[S-xx.yy.zz] …", got "${title}"`);
          else if (m && s[1] !== m[1]) at(f, sf, n, 'R5-naming', `story S-${s[1]}.… belongs in the spec file of feature F-${s[1]}, not F-${m[1]}`);
        }
        if (/(^|\.)(only)$/.test(c)) at(f, sf, n, 'R6-no-focus', '.only would hide the rest of the suite');
        if (/(^|\.)(skip|fixme|fail)$/.test(c) && c.startsWith('test')) at(f, sf, n, 'R6-no-focus', 'a spec is not skipped or expected to fail: move it to e2e/pending or list an exception');
      }
    });
  }

  // R3 drivers act and read as a user: no interception, no answering on an application's behalf, no reading through a
  // test-only route, no assertions, no fixed waits.
  for (const f of drivers) {
    const sf = parse(f);
    const isSettle = path.basename(f) === 'settle.ts';
    walk(sf, (n) => {
      if (ts.isCallExpression(n)) {
        const c = callee(n);
        if (/(^|\.)(route|routeFromHAR|routeWebSocket|unroute|setExtraHTTPHeaders|setOffline)$/.test(c))
          at(f, sf, n, 'R3-no-interception', `${c}(): a driver never intercepts or answers a request`);
        if (/(^|\.)waitForTimeout$/.test(c) && !isSettle) at(f, sf, n, 'R3-no-fixed-wait', 'wait for the page (settle), not the clock');
        if (/^expect(\.|$)/.test(c)) at(f, sf, n, 'R3-no-assert', 'drivers never assert');
      }
      if (ts.isImportDeclaration(n) && text(n.moduleSpecifier) === '@playwright/test' &&
          n.importClause?.namedBindings && ts.isNamedImports(n.importClause.namedBindings) &&
          n.importClause.namedBindings.elements.some((e) => e.name.text === 'expect')) at(f, sf, n, 'R3-no-assert', 'drivers never import expect');
      // a test-only route only inside a setup action (`given…`), and its response is never read
      if ((ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) || ts.isTemplateHead(n)) && n.text.includes('/__test/')) {
        let fn = n.parent;
        while (fn && !(ts.isMethodDeclaration(fn) || ts.isFunctionDeclaration(fn))) fn = fn.parent;
        const name = fn?.name?.getText(sf) ?? '';
        if (!/^given[A-Z]/.test(name)) at(f, sf, n, 'R3-test-route-setup-only', 'a test-only route is used only by a setup action (given…)');
        else walk(fn, (k) => {
          if (ts.isCallExpression(k) && /(^|\.)(json|text|body)$/.test(callee(k))) at(f, sf, k, 'R3-test-route-setup-only', 'a setup action never reads what a test-only route answers');
        });
      }
    });
  }
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const i = process.argv.indexOf('--root');
  const root = path.resolve(i >= 0 ? process.argv[i + 1] : '.');
  const found = lint(root);
  for (const x of found) console.log(`${x.file}:${x.line}  ${x.rule}  ${x.message}`);
  console.log(found.length ? `spec lint: ${found.length} finding(s)` : 'spec lint: clean');
  process.exit(found.length ? 1 : 0);
}
