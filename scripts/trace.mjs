#!/usr/bin/env node
// The trace (docs/trace.md): every numbered statement of docs/system-design.md (A1, A2, …) and every quality
// requirement of docs/quality-requirements.md (QR-01, …) against the tests that carry its number, and whether a check
// of it has been shown to bite. Generated from the tests; never edited by hand.
//
//   npm run trace            writes docs/trace.md; lists rows without tests on stderr (exit 0)
//
// A test carries a number when the number appears as `[A12]` or `[QR-05]` in its own title or in an enclosing
// describe's title (unit and integration tests under test/, and e2e specs), or as `@A12` / `@QR-05` in a Playwright
// `tag` option on the test or an enclosing describe (e2e specs, whose titles the exceptions file names and so never
// change). Only the specs under e2e/specs count: e2e/pending is outside the suite.
//
// The bite column comes from docs/bite-checks.yaml (the record of bite checks) when it exists: a list of entries, each a block of
// `key: value` lines starting with `- `, values on one line (quoted or plain):
//
//   - number: A9
//     broke: dropped the partial unique index on signups
//     check: test/integration/booking.test.ts (two failed)
//     result: bit            # bit | did-not-bite
//     ref: review/bite-a9 at 1a2b3c4
//
// A row with at least one `bit` entry shows them; a row whose entries all did not bite reads `did not bite`; a row
// with no entry reads `not shown to bite`.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";

const root = execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim();
const at = (...p) => path.join(root, ...p);
const commit = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: root, encoding: "utf8" }).trim();

/** The statements and quality requirements, in document order: id, title, the kind of check the document gives. */
function requirements() {
  const rows = [];
  const design = readFileSync(at("docs/system-design.md"), "utf8");
  const statements = design.slice(design.indexOf("## 16. Numbered statements"));
  for (const block of statements.split(/\n(?=- \*\*A\d+ )/).slice(1)) {
    const m = /^- \*\*(A\d+) (\[commitment\] )?([^*]+?)\*\*/.exec(block);
    if (!m) continue;
    const item = oneLine(block.split(/\n(?=\S)/)[0]);
    const check = /Check: (.*)$/.exec(item);
    rows.push({ id: m[1], commitment: Boolean(m[2]), title: m[3].trim().replace(/\.$/, ""), check: check ? oneLine(check[1]) : "" });
  }
  const qr = readFileSync(at("docs/quality-requirements.md"), "utf8");
  for (const block of qr.split(/\n(?=- \*\*QR-\d+ )/).slice(1)) {
    const m = /^- \*\*(QR-\d+) ([^*]+?)\*\*/.exec(block);
    if (!m) continue;
    const item = oneLine(block.split(/\n(?=\S)/)[0]);
    const test = /Test: (.*)$/.exec(item);
    rows.push({ id: m[1], commitment: false, title: m[2].trim().replace(/\.$/, ""), check: test ? oneLine(test[1]) : "" });
  }
  return rows;
}

const oneLine = (s) => s.replace(/\s+/g, " ").trim().replace(/\.$/, "");

function files(dir, pattern) {
  if (!existsSync(at(dir))) return [];
  return readdirSync(at(dir), { recursive: true }).map(String).filter((f) => pattern.test(f)).sort().map((f) => path.join(dir, f));
}

const literal = (n) => (n && (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) ? n.text : undefined);
const calleeName = (e) => (ts.isIdentifier(e) ? e.text : ts.isPropertyAccessExpression(e) ? `${calleeName(e.expression)}.${e.name.text}` : "");

/** The tags of a Playwright details argument (`{ tag: "@x" }` or `{ tag: ["@x", "@y"] }`). */
function tagsOf(details) {
  if (!details || !ts.isObjectLiteralExpression(details)) return [];
  const prop = details.properties.find((p) => ts.isPropertyAssignment(p) && p.name.getText() === "tag");
  if (!prop) return [];
  const v = prop.initializer;
  if (ts.isArrayLiteralExpression(v)) return v.elements.map(literal).filter(Boolean);
  return [literal(v)].filter(Boolean);
}

/** Every test of a file with its full title, the titles and tags of its describes, and its own tags. */
function testsOf(file, kind) {
  const sf = ts.createSourceFile(file, readFileSync(at(file), "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const isDescribe = (c) => (kind === "e2e" ? c === "test.describe" : c === "describe");
  const isTest = (c) => (kind === "e2e" ? c === "test" : c === "it");
  const out = [];
  const visit = (node, scope) => {
    if (ts.isCallExpression(node)) {
      const c = calleeName(node.expression);
      const title = literal(node.arguments[0]);
      const details = node.arguments.length > 2 ? node.arguments[1] : undefined;
      if (title !== undefined && isDescribe(c)) {
        const inner = { titles: [...scope.titles, title], tags: [...scope.tags, ...tagsOf(details)] };
        node.arguments.forEach((a) => visit(a, inner));
        return;
      }
      if (title !== undefined && isTest(c)) {
        out.push({ file, kind, titles: [...scope.titles, title], tags: [...scope.tags, ...tagsOf(details)] });
        return;
      }
    }
    ts.forEachChild(node, (n) => visit(n, scope));
  };
  visit(sf, { titles: [], tags: [] });
  return out;
}

/** The numbers a test carries. */
function numbersOf(t) {
  const ids = new Set();
  for (const title of t.titles) for (const m of title.matchAll(/\[(A\d+|QR-\d+)\]/g)) ids.add(m[1]);
  for (const tag of t.tags) { const m = /^@(A\d+|QR-\d+)$/.exec(tag); if (m) ids.add(m[1]); }
  return ids;
}

/** docs/bite-checks.yaml, in the subset the header describes. */
function biteChecks() {
  const file = at("docs/bite-checks.yaml");
  if (!existsSync(file)) return [];
  const entries = [];
  let cur;
  for (const raw of readFileSync(file, "utf8").split("\n")) {
    const line = raw.replace(/\s+#.*$/, "");
    if (!line.trim() || line.trimStart().startsWith("#")) continue;
    const m = /^(\s*-\s+|\s+)([a-z_]+):\s*(.*)$/.exec(line);
    if (!m) throw new Error(`docs/bite-checks.yaml: cannot read "${raw}"`);
    if (m[1].includes("-")) entries.push((cur = {}));
    if (!cur) throw new Error(`docs/bite-checks.yaml: "${raw}" comes before the first entry`);
    cur[m[2]] = m[3].replace(/^(["'])(.*)\1$/, "$2");
  }
  for (const e of entries) {
    if (!/^(A\d+|QR-\d+)$/.test(e.number ?? "")) throw new Error(`docs/bite-checks.yaml: an entry without a valid number: ${JSON.stringify(e)}`);
    if (!["bit", "did-not-bite"].includes(e.result)) throw new Error(`docs/bite-checks.yaml: ${e.number}: result must be bit or did-not-bite`);
  }
  return entries;
}

const cell = (s) => s.replace(/\|/g, "\\|").replace(/\n/g, " ");

function main() {
  const reqs = requirements();
  const tests = [
    ...files("test", /\.test\.ts$/).flatMap((f) => testsOf(f, "unit")),
    ...files("e2e/specs", /\.spec\.ts$/).flatMap((f) => testsOf(f, "e2e")),
  ];
  const bites = biteChecks();
  const known = new Set(reqs.map((r) => r.id));
  const unknown = [...new Set(tests.flatMap((t) => [...numbersOf(t)]).filter((id) => !known.has(id)))];
  const lines = [
    "# Trace",
    "",
    `Generated by \`npm run trace\` (\`scripts/trace.mjs\`) at commit \`${commit}\`. Do not edit by hand.`,
    "",
    "Each numbered statement of `docs/system-design.md` (section 16) and each quality requirement of",
    "`docs/quality-requirements.md`, against the tests that carry its number (`[A12]` in a test's or its describe's",
    "title, or `@A12` in an e2e spec's Playwright tag). An e2e spec runs on both applications unless it is marked",
    "`@new-only` or `@legacy-only`. The bite column comes from the bite checks (`docs/bite-checks.yaml`; the parity",
    "suite's are in `docs/bite-checks-e2e.md`): what was broken, the check that failed, and where; a row with no such",
    "record reads `not shown to bite`.",
    "",
  ];
  const summary = { rows: reqs.length, withTests: 0, bit: 0 };
  const missing = [];
  const body = ["| Number | What it protects | Check (as the document says) | Tests | Bite |", "|---|---|---|---|---|"];
  for (const r of reqs) {
    const mine = tests.filter((t) => numbersOf(t).has(r.id));
    if (mine.length) summary.withTests++;
    else missing.push(`${r.id} ${r.title}`);
    const testCell = mine.length
      ? mine.map((t) => {
          const name = t.titles.join(" › ");
          const where = t.kind === "e2e" ? (/@new-only/.test(name) ? " (new only)" : /@legacy-only/.test(name) ? " (legacy only)" : " (both applications)") : "";
          return `\`${t.file}\`: ${name}${where}`;
        }).join("<br>")
      : "**no test**";
    const mineBites = bites.filter((b) => b.number === r.id);
    const bit = mineBites.filter((b) => b.result === "bit");
    if (bit.length) summary.bit++;
    const biteCell = bit.length
      ? bit.map((b) => `broke: ${b.broke ?? "?"}; failed: ${b.check ?? "?"}${b.ref ? ` (${b.ref})` : ""}`).join("<br>")
      : mineBites.length ? `did not bite: ${mineBites.map((b) => b.broke ?? "?").join("; ")}` : "not shown to bite";
    body.push(`| ${r.id}${r.commitment ? " (commitment)" : ""} | ${cell(r.title)} | ${cell(r.check || "not given")} | ${cell(testCell)} | ${cell(biteCell)} |`);
  }
  lines.push(
    `${summary.rows} rows: ${summary.withTests} with at least one test, ${summary.rows - summary.withTests} without; ${summary.bit} shown to bite.`,
    "",
    ...(missing.length ? ["Rows without a test (reported as not met):", "", ...missing.map((m) => `- ${m}`), ""] : []),
    ...(unknown.length ? [`Numbers carried by tests but defined nowhere: ${unknown.join(", ")}.`, ""] : []),
    ...body,
    "",
  );
  writeFileSync(at("docs/trace.md"), lines.join("\n"));
  for (const m of missing) console.error(`trace: no test: ${m}`);
  for (const u of unknown) console.error(`trace: a test carries ${u}, which no document defines`);
  console.error(`trace: docs/trace.md at ${commit}: ${summary.rows} rows, ${summary.withTests} with tests, ${summary.bit} shown to bite`);
}

main();
