// Project rules (docs/system-design.md A31-A37) on top of the recommended TypeScript rules. Each rule names the
// statement it holds; docs/conventions.md lists them for newcomers.
import js from "@eslint/js";
import tseslint from "typescript-eslint";
import globals from "globals";

const restrict = (paths, patterns = []) => ["error", { paths, patterns }];

// A34: one part of the server (server/time) reads the clock and does date arithmetic; nothing else reads the clock,
// builds a date from local-time parts, or uses a local-time Date method.
const TIME = "A34: dates and the clock go through server/time.";
const LOCAL_TIME_METHODS = "getDate|getDay|getMonth|getFullYear|getYear|getHours|getMinutes|getSeconds|getMilliseconds|getTimezoneOffset|setDate|setMonth|setFullYear|setYear|setHours|setMinutes|setSeconds|setMilliseconds|toLocaleDateString|toLocaleTimeString|toLocaleString|toDateString|toTimeString";
const timeSyntax = [
  { selector: "CallExpression[callee.object.name='Date'][callee.property.name='now']", message: TIME },
  { selector: "NewExpression[callee.name='Date'][arguments.length=0]", message: TIME },
  { selector: "NewExpression[callee.name='Date'][arguments.length>1]", message: TIME },
  { selector: `CallExpression[callee.property.name=/^(${LOCAL_TIME_METHODS})$/]`, message: TIME },
  // Reading a date from text: a string without an offset is read in the server's local time.
  { selector: "CallExpression[callee.object.name='Date'][callee.property.name='parse']", message: TIME },
  { selector: "NewExpression[callee.name='Date'][arguments.length=1] > :matches(Literal[raw=/^[\"']/], TemplateLiteral).arguments", message: TIME },
];
const LUXON = { name: "luxon", message: TIME };
const PG = { name: "pg", message: "A32: queries go through server/db." };

// A33: a transaction is opened only by the one helper (server/db/pool.server.ts withTransaction).
const TX = "A33: open a transaction with withTransaction (server/db/pool.server.ts).";
const txSyntax = [
  { selector: "CallExpression[callee.property.name='query'] > Literal.arguments:first-child[value=/^\\s*(BEGIN|START\\s+TRANSACTION|COMMIT|ROLLBACK|END)\\b/i]", message: TX },
  { selector: "CallExpression[callee.property.name='query'] > TemplateLiteral.arguments:first-child[quasis.0.value.raw=/^\\s*(BEGIN|START\\s+TRANSACTION|COMMIT|ROLLBACK|END)\\b/i]", message: TX },
];

// A35: the environment is read in one place, however it is reached (`process.env.X`, `process["env"]`,
// `const { env } = process`).
const ENV = "A35: read configuration through server/config.";
const envSyntax = [
  { selector: "MemberExpression[object.name='process'][computed=true][property.value='env']", message: ENV },
  { selector: "VariableDeclarator[init.type='Identifier'][init.name='process'] > ObjectPattern", message: ENV },
];

export default tseslint.config(
  { ignores: ["build/", ".react-router/", "node_modules/", "reports/", "test-results/", "e2e/lint/fixtures/", ".agentic/", ".claude/"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  { languageOptions: { globals: { ...globals.node } } },
  { files: ["app/**"], languageOptions: { globals: { ...globals.browser } } },
  {
    rules: {
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_" }],
      // A35: the environment is read in one place.
      "no-restricted-properties": ["error", { object: "process", property: "env", message: ENV }],
      "no-restricted-syntax": ["error", ...envSyntax, ...timeSyntax, ...txSyntax],
      "no-restricted-imports": restrict([LUXON]),
    },
  },
  {
    // The configuration module reads the environment (A35); the other rules still apply.
    files: ["server/config/**"],
    rules: { "no-restricted-properties": "off", "no-restricted-syntax": ["error", ...timeSyntax, ...txSyntax] },
  },
  {
    // The time module reads the clock and uses Luxon (A34).
    files: ["server/time/**"],
    rules: { "no-restricted-syntax": ["error", ...envSyntax, ...txSyntax], "no-restricted-imports": restrict([PG]) },
  },
  {
    // The one transaction helper (A33).
    files: ["server/db/pool.server.ts"],
    rules: { "no-restricted-syntax": ["error", ...envSyntax, ...timeSyntax] },
  },
  {
    // Tooling and tests are outside the application's rules.
    files: ["playwright.config.ts", "e2e/**", "ci/**", "test/**"],
    rules: { "no-restricted-properties": "off", "no-restricted-syntax": "off", "no-restricted-imports": "off" },
  },
  {
    // A32: only the data-access layer talks to PostgreSQL.
    files: ["**/*.{ts,tsx}"],
    ignores: ["server/db/**", "server/session/**", "server/time/**", "scripts/**", "test/**", "e2e/**", "ci/**", "playwright.config.ts"],
    rules: {
      "no-restricted-imports": restrict([PG, LUXON]),
    },
  },
  {
    // A31 and A37: pages are whole-page requests, and page code holds no rules or data access.
    files: ["app/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": restrict(
        [
          PG,
          LUXON,
          { name: "react-router", importNames: ["Link", "NavLink", "useFetcher", "useSubmit", "useNavigate", "useRevalidator", "Await"], message: "A31: links and forms are whole-page requests: use <a> and <Form reloadDocument>." },
        ],
        [
          { group: ["**/server/db/*", "**/server/db/**"], message: "A37: pages call domain functions, never the data-access layer." },
          { group: ["**/server/time/*", "**/server/time/**"], message: "A37: pages hold no rules: the site zone and today are worked out by domain functions (A26)." },
        ],
      ),
      "no-restricted-syntax": [
        "error",
        ...envSyntax,
        ...timeSyntax,
        ...txSyntax,
        { selector: "JSXOpeningElement[name.name='Form']:not(:has(JSXAttribute[name.name='reloadDocument']))", message: "A31: every <Form> is a whole-page request (reloadDocument)." },
        { selector: "ImportDeclaration[importKind!='type'][source.value=/server\\/(?!.*\\.server$)/]", message: "A37: pages import only *.server modules (or types) from server/." },
      ],
    },
  },
);
