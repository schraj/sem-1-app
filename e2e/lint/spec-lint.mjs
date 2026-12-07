#!/usr/bin/env node
// The spec lint: the rules of the parity suite that a machine can check (CLAUDE.md stage 7). Each rule is listed, with
// what it protects, in e2e/lint/README.md, and broken on purpose by the fixtures in test/unit/spec-lint.test.ts (each
// breaks one rule; one keeps every rule, including the allowed cases).
//   node e2e/lint/spec-lint.mjs [--root <dir>]   checks <root>/e2e and <root>/playwright.config.ts; exit 1 on a finding
//
// Where the rules apply:
//   specs     e2e/specs/**, e2e/pending/**            R1, R2, R4, R5, R6
//   drivers   e2e/drivers/**                          R1, R3 (all of it)
//   helpers   every other .ts file under e2e/ (fixtures.ts, accounts.ts, …; not e2e/lint/)
//                                                     R1, R3-no-interception, R3-test-route-setup-only
//   config    playwright.config.ts                    R1
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const FEATURE_FILE = /^F-(\d{2}\.\d{2})-[a-z0-9-]+\.spec\.ts$/;
const STORY_TITLE = /^\[S-(\d{2}\.\d{2})\.\d{2}\] \S/;
/** The only fixture a spec may take. */
const SPEC_FIXTURES = ['driver'];
const INTERCEPT = /^(route|routeFromHAR|routeWebSocket|unroute|unrouteAll|setExtraHTTPHeaders|setOffline)$/;
const READS = /^(json|text|body|status|statusText|ok|headers|headersArray|headerValue|allHeaders)$/;
const TEST_ROUTE = '/__test/';
const REQUESTS = /^(get|post|put|patch|delete|fetch|head|goto)$/;
/** Options that point a test at another address or undo the host block; only playwright.config.ts sets them. */
const TARGET_OPTIONS = ['baseURL', 'launchOptions'];

function files(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((n) => {
    const p = path.join(dir, n);
    return statSync(p).isDirectory() ? files(p) : [p];
  });
}

const parse = (file) => ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);

function walk(node, visit) {
  visit(node);
  ts.forEachChild(node, (c) => walk(c, visit));
}

const text = (n) => (n && (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) ? n.text : undefined);

/** The member a property or element access names: `a.b` and `a["b"]` → "b"; otherwise undefined. */
function member(n) {
  if (ts.isPropertyAccessExpression(n)) return n.name.text;
  if (ts.isElementAccessExpression(n)) return text(n.argumentExpression);
  return undefined;
}

/** `a.b["c"](...)` → "a.b.c"; a call in the chain is skipped (`test.info().project` → "test.info.project"). */
function chain(e) {
  const parts = [];
  while (e) {
    const m = member(e);
    if (m !== undefined) { parts.unshift(m); e = e.expression; }
    else if (ts.isIdentifier(e)) { parts.unshift(e.text); e = undefined; }
    else if (ts.isCallExpression(e) || ts.isParenthesizedExpression(e) || ts.isNonNullExpression(e) || ts.isAwaitExpression(e)) e = e.expression;
    else if (ts.isAsExpression(e) || ts.isTypeAssertionExpression?.(e)) e = e.expression;
    else e = undefined;
  }
  return parts.join('.');
}
const callee = (call) => chain(call.expression);

/** The name of the function a node is in: a method, a function, or an arrow/function bound to a name. */
function enclosingFunction(n) {
  for (let p = n.parent; p; p = p.parent) {
    if (ts.isMethodDeclaration(p) || ts.isFunctionDeclaration(p)) return { fn: p, name: p.name?.getText() ?? '' };
    if (ts.isArrowFunction(p) || ts.isFunctionExpression(p)) {
      const h = p.parent;
      const name = h && (ts.isPropertyDeclaration(h) || ts.isVariableDeclaration(h) || ts.isPropertyAssignment(h)) ? h.name.getText() : '';
      return { fn: p, name };
    }
  }
  return { fn: undefined, name: '' };
}

/** Every literal part of a string or template that contains the test-route prefix. */
const literalParts = (n) =>
  ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) || ts.isTemplateHead(n) || ts.isTemplateMiddle(n) || ts.isTemplateTail(n);

/** The rules. Each returns findings `{ rule, file, line, message }`. */
export function lint(root) {
  const out = [];
  const at = (file, sf, node, rule, message) =>
    out.push({ rule, file: path.relative(root, file), line: sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1, message });

  const e2e = path.join(root, 'e2e');
  const ts_ = (f) => f.endsWith('.ts');
  const specDirs = { specs: files(path.join(e2e, 'specs')).filter(ts_), pending: files(path.join(e2e, 'pending')).filter(ts_) };
  const specs = [...specDirs.specs, ...specDirs.pending];
  const drivers = files(path.join(e2e, 'drivers')).filter(ts_);
  const helpers = files(e2e).filter(ts_).filter((f) => !specs.includes(f) && !drivers.includes(f) && !f.startsWith(path.join(e2e, 'lint') + path.sep));
  const config = path.join(root, 'playwright.config.ts');
  const settleFile = path.join(e2e, 'drivers', 'settle.ts');

  // R1 no retries, anywhere in the suite or its configuration.
  for (const f of [...specs, ...drivers, ...helpers, config].filter(existsSync)) {
    const sf = parse(f);
    walk(sf, (n) => {
      if (ts.isPropertyAssignment(n) && (ts.isIdentifier(n.name) || ts.isStringLiteral(n.name)) && n.name.text === 'retries') {
        const v = n.initializer;
        if (!(ts.isNumericLiteral(v) && v.text === '0')) at(f, sf, n, 'R1-no-retries', 'retries must be the literal 0 on every target');
      }
      if (ts.isShorthandPropertyAssignment(n) && n.name.text === 'retries') at(f, sf, n, 'R1-no-retries', 'retries must be the literal 0 on every target');
      if (member(n) === 'retry') at(f, sf, n, 'R1-no-retries', 'code may not depend on the retry count');
      if (ts.isCallExpression(n) && /(^|\.)toPass$/.test(callee(n))) at(f, sf, n, 'R1-no-retries', 'expect().toPass() retries an assertion');
    });
  }

  // R5 one spec file per feature in each directory; a feature in both specs/ and pending/ uses one file name.
  const byFeature = new Map();
  for (const [dir, list] of Object.entries(specDirs)) {
    for (const f of list) {
      const m = FEATURE_FILE.exec(path.basename(f));
      if (!m) continue;
      const k = `${dir}:${m[1]}`;
      if (byFeature.has(k)) { const sf = parse(f); at(f, sf, sf, 'R5-naming', `one spec file per feature: F-${m[1]} already has ${path.basename(byFeature.get(k))} in e2e/${dir}`); }
      else byFeature.set(k, f);
    }
  }
  for (const [k, f] of byFeature) {
    if (!k.startsWith('pending:')) continue;
    const other = byFeature.get(`specs:${k.slice(8)}`);
    if (other && path.basename(other) !== path.basename(f)) { const sf = parse(f); at(f, sf, sf, 'R5-naming', `one spec file per feature: ${path.basename(f)} must be named as ${path.basename(other)} in e2e/specs`); }
  }

  // R2 specs talk only to a driver; R4 never branch on the target; R5 naming; R6 nothing focused or skipped.
  for (const f of specs) {
    const sf = parse(f);
    const base = path.basename(f);
    const m = FEATURE_FILE.exec(base);
    if (!m) at(f, sf, sf, 'R5-naming', `spec file ${base} must be named F-<feature id>-<words>.spec.ts`);
    const isDescribe = (c) => /^test\.describe(\.(serial|parallel|only|skip|fixme))?$/.test(c);
    const isTestCall = (c) => /^test(\.(only|skip|fixme|fail|slow))?$/.test(c);
    walk(sf, (n) => {
      if (ts.isImportDeclaration(n)) {
        const from = text(n.moduleSpecifier);
        if (from !== '../fixtures') at(f, sf, n, 'R2-driver-only', `a spec imports only from ../fixtures, not ${from}`);
      }
      if (ts.isAsExpression(n) && n.type.kind === ts.SyntaxKind.AnyKeyword) at(f, sf, n, 'R2-driver-only', 'a spec does not escape the driver\'s types (as any)');
      const mem = member(n);
      if (['page', 'context', 'browser', 'request', 'browserName'].includes(mem)) at(f, sf, n, 'R2-driver-only', `a spec uses the driver, never .${mem}`);
      if (['project', 'baseURL', 'metadata'].includes(mem)) at(f, sf, n, 'R4-no-target-branch', `a spec never reads .${mem}: same spec, same expectation, on both applications`);
      if (mem === 'info' && ts.isPropertyAccessExpression(n) && chain(n) === 'test.info') at(f, sf, n, 'R4-no-target-branch', 'a spec never reads test.info()');
      if (mem === 'use' && ts.isPropertyAccessExpression(n) && chain(n) === 'test.use') at(f, sf, n, 'R4-no-target-branch', 'a spec never overrides options (test.use): the configuration chooses the target');
      if (mem === 'env' && ts.isPropertyAccessExpression(n) && chain(n) === 'process.env') at(f, sf, n, 'R4-no-target-branch', 'a spec never reads the environment');
      if (ts.isIdentifier(n) && n.text === 'process' && !(n.parent && ts.isPropertyAccessExpression(n.parent) && n.parent.expression === n && n.parent.name.text === 'env')) at(f, sf, n, 'R4-no-target-branch', 'a spec never reads the environment');
      if (mem === 'constructor') at(f, sf, n, 'R4-no-target-branch', 'a spec never inspects the driver it was given');
      // An alias of `test` would hide .only/.skip from these checks.
      if (ts.isVariableDeclaration(n) && n.initializer && /^test(\.|$)/.test(chain(n.initializer)) && !ts.isCallExpression(n.initializer)) at(f, sf, n, 'R6-no-focus', 'a spec does not alias test');
      if (ts.isCallExpression(n)) {
        const c = callee(n);
        if (/^test(\.|$)/.test(c)) {
          // The callback's fixtures: destructured, and only the driver.
          for (const fnArg of n.arguments.filter((a) => ts.isArrowFunction(a) || ts.isFunctionExpression(a))) {
            const [first, second] = fnArg.parameters;
            if (first && !ts.isObjectBindingPattern(first.name)) at(f, sf, first, 'R2-driver-only', 'a spec takes its fixtures destructured ({ driver })');
            if (first && ts.isObjectBindingPattern(first.name)) {
              for (const el of first.name.elements) {
                const name = (el.propertyName ?? el.name).getText(sf);
                if (name === 'baseURL') at(f, sf, el, 'R4-no-target-branch', 'a spec never reads the target\'s address');
                else if (!SPEC_FIXTURES.includes(name)) at(f, sf, el, 'R2-driver-only', `a spec uses only the driver, never the ${name} fixture`);
              }
            }
            if (second) at(f, sf, second, 'R4-no-target-branch', 'a spec never reads the test\'s info (its project or target)');
          }
        }
        if (isDescribe(c)) {
          const title = text(n.arguments[0]);
          if (title === undefined) at(f, sf, n, 'R5-naming', 'a describe title is a literal string "[S-xx.yy.zz] …"');
          else {
            const s = STORY_TITLE.exec(title);
            if (!s) at(f, sf, n, 'R5-naming', `describe titles start with the story id: "[S-xx.yy.zz] …", got "${title}"`);
            else if (m && s[1] !== m[1]) at(f, sf, n, 'R5-naming', `story S-${s[1]}.… belongs in the spec file of feature F-${s[1]}, not F-${m[1]}`);
          }
        }
        if (isTestCall(c) && n.arguments.length > 1) {
          let inside = false;
          for (let p = n.parent; p && !inside; p = p.parent) if (ts.isCallExpression(p) && isDescribe(callee(p))) inside = true;
          if (!inside) at(f, sf, n, 'R5-naming', 'every test is inside its story\'s describe');
        }
        if (/^test(\.[a-z]+)*\.only$/.test(c)) at(f, sf, n, 'R6-no-focus', '.only would hide the rest of the suite');
        if (/^test(\.[a-z]+)*\.(skip|fixme|fail)$/.test(c)) at(f, sf, n, 'R6-no-focus', 'a spec is not skipped or expected to fail: move it to e2e/pending or list an exception');
      }
    });
  }

  // R3 drivers and helpers act and read as a user: no interception, no answering on an application's behalf, no
  // reading through a test-only route; drivers also never assert and never wait on the clock.
  for (const f of [...drivers, ...helpers]) {
    const sf = parse(f);
    const isDriver = drivers.includes(f);
    const isSettle = f === settleFile;
    const expectNames = new Set(), pwNamespaces = new Set();
    walk(sf, (n) => {
      if (ts.isImportDeclaration(n) && text(n.moduleSpecifier) === '@playwright/test' && n.importClause) {
        const nb = n.importClause.namedBindings;
        if (nb && ts.isNamedImports(nb)) for (const e of nb.elements) if ((e.propertyName ?? e.name).text === 'expect') expectNames.add(e.name.text);
        if (nb && ts.isNamespaceImport(nb)) pwNamespaces.add(nb.name.text);
        if (n.importClause.name) pwNamespaces.add(n.importClause.name.text);
      }
    });
    walk(sf, (n) => {
      if (!isDriver && (ts.isPropertyAssignment(n) || ts.isShorthandPropertyAssignment(n)) && TARGET_OPTIONS.includes(n.name.getText(sf).replace(/^["']|["']$/g, '')))
        at(f, sf, n, 'R4-no-target-branch', `${n.name.getText(sf)} is set only in playwright.config.ts`);
      if (ts.isCallExpression(n)) {
        const c = callee(n);
        const last = c.split('.').pop() ?? '';
        if (INTERCEPT.test(last)) at(f, sf, n, 'R3-no-interception', `${c}(): the suite never intercepts or answers a request`);
        if (isDriver && !isSettle && (last === 'waitForTimeout' || c === 'setTimeout' || c === 'setInterval'))
          at(f, sf, n, 'R3-no-fixed-wait', 'wait for the page (settle.ts), not the clock');
      }
      if (isDriver && ts.isIdentifier(n) && expectNames.has(n.text) && !ts.isImportSpecifier(n.parent)) at(f, sf, n, 'R3-no-assert', 'drivers never assert');
      if (isDriver && member(n) === 'expect' && ts.isIdentifier(n.expression) && pwNamespaces.has(n.expression.text)) at(f, sf, n, 'R3-no-assert', 'drivers never assert');
      // A test-only route only inside a setup action (`given…`); what it answers is never read or returned.
      if (literalParts(n) && n.text.includes(TEST_ROUTE)) {
        const { fn, name } = enclosingFunction(n);
        if (!isDriver || !fn || !/^given[A-Z]/.test(name)) at(f, sf, n, 'R3-test-route-setup-only', 'a test-only route is used only by a driver\'s setup action (given…)');
        else walk(fn, (k) => {
          if (ts.isCallExpression(k) && READS.test(callee(k).split('.').pop() ?? '')) at(f, sf, k, 'R3-test-route-setup-only', 'a setup action never reads what a test-only route answers');
          if (ts.isReturnStatement(k) && k.expression && enclosingFunction(k).fn === fn) at(f, sf, k, 'R3-test-route-setup-only', 'a setup action returns nothing for others to read');
          if (ts.isArrowFunction(fn) && k === fn && !ts.isBlock(fn.body)) at(f, sf, k, 'R3-test-route-setup-only', 'a setup action returns nothing for others to read');
          // Closed rule: a request in a setup action only stands alone as an awaited statement, so what it answers is
          // never kept, passed on or returned.
          if (ts.isCallExpression(k) && REQUESTS.test(callee(k).split('.').pop() ?? '')) {
            const p = k.parent;
            if (!(p && ts.isAwaitExpression(p) && p.parent && ts.isExpressionStatement(p.parent)))
              at(f, sf, k, 'R3-test-route-setup-only', 'in a setup action a request stands alone (`await x.post(…);`): what it answers is never kept, passed on or returned');
          }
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
