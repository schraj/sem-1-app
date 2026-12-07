// Project rules (docs/system-design.md A31-A37) on top of the recommended TypeScript rules. Each rule names the
// statement it holds; docs/conventions.md lists them for newcomers.
import js from "@eslint/js";
import tseslint from "typescript-eslint";
import globals from "globals";

const restrict = (paths, patterns = []) => ["error", { paths, patterns }];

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
      "no-restricted-syntax": ["error", ...envSyntax],
    },
  },
  {
    files: ["server/config/**", "playwright.config.ts", "e2e/**", "ci/**", "scripts/**/*.test.ts", "test/**"],
    rules: { "no-restricted-properties": "off", "no-restricted-syntax": "off" },
  },
  {
    // A32: only the data-access layer talks to PostgreSQL.
    files: ["**/*.{ts,tsx}"],
    ignores: ["server/db/**", "server/session/**", "scripts/**", "test/**"],
    rules: {
      "no-restricted-imports": restrict([{ name: "pg", message: "A32: queries go through server/db." }]),
    },
  },
  {
    // A31 and A37: pages are whole-page requests, and page code holds no rules or data access.
    files: ["app/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": restrict(
        [
          { name: "pg", message: "A32: queries go through server/db." },
          { name: "react-router", importNames: ["Link", "NavLink", "useFetcher", "useSubmit", "useNavigate", "useRevalidator", "Await"], message: "A31: links and forms are whole-page requests: use <a> and <Form reloadDocument>." },
        ],
        [{ group: ["**/server/db/*", "**/server/db/**"], message: "A37: pages call domain functions, never the data-access layer." }],
      ),
      "no-restricted-syntax": [
        "error",
        ...envSyntax,
        { selector: "JSXOpeningElement[name.name='Form']:not(:has(JSXAttribute[name.name='reloadDocument']))", message: "A31: every <Form> is a whole-page request (reloadDocument)." },
        { selector: "ImportDeclaration[importKind!='type'][source.value=/server\\/(?!.*\\.server$)/]", message: "A37: pages import only *.server modules (or types) from server/." },
      ],
    },
  },
);
