// The project's lint rules (eslint.config.js) catch what they are for: A31 to A35 and A37.
import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";

const eslint = new ESLint({ cwd: process.cwd() });
async function messages(code: string, filePath: string) {
  const [result] = await eslint.lintText(code, { filePath });
  return (result?.messages ?? []).map((m) => m.message);
}
const has = (ms: string[], id: string) => ms.some((m) => m.includes(`${id}:`));

describe("project lint rules", () => {
  it("[A31] refuses client-side navigation and a <Form> without reloadDocument in page code", async () => {
    expect(has(await messages(`import { Link } from "react-router";\nexport const X = Link;\n`, "app/routes/x.tsx"), "A31")).toBe(true);
    expect(has(await messages(`import { useFetcher } from "react-router";\nexport const X = useFetcher;\n`, "app/routes/x.tsx"), "A31")).toBe(true);
    expect(has(await messages(`import { Form } from "react-router";\nexport const X = () => <Form method="post" />;\n`, "app/routes/x.tsx"), "A31")).toBe(true);
    expect(await messages(`import { Form } from "react-router";\nexport const X = () => <Form method="post" reloadDocument />;\n`, "app/routes/x.tsx")).toEqual([]);
  });

  it("[A32] refuses pg outside the data-access layer", async () => {
    expect(has(await messages(`import pg from "pg";\nexport const X = pg;\n`, "server/domain/x.server.ts"), "A32")).toBe(true);
    expect(await messages(`import pg from "pg";\nexport const X = pg;\n`, "server/db/x.server.ts")).toEqual([]);
    expect(has(await messages(`import pg from "pg";\nexport const X = pg;\n`, "server/time/x.server.ts"), "A32")).toBe(true);
  });

  it("[A33] refuses opening or ending a transaction outside the one helper", async () => {
    for (const code of [
      `export const f = (c: { query(s: string): void }) => c.query("BEGIN");\n`,
      `export const f = (c: { query(s: string): void }) => c.query("  start transaction");\n`,
      "export const f = (c: { query(s: string): void }) => c.query(`COMMIT`);\n",
      `export const f = (c: { query(s: string): void }) => c.query("ROLLBACK");\n`,
    ]) {
      expect(has(await messages(code, "server/db/x.server.ts"), "A33"), code).toBe(true);
      expect(has(await messages(code, "scripts/x.ts"), "A33"), code).toBe(true);
    }
    expect(await messages(`export const f = (c: { query(s: string): void }) => c.query("BEGIN");\n`, "server/db/pool.server.ts")).toEqual([]);
    expect(await messages(`export const f = (c: { query(s: string): void }) => c.query("SELECT 1");\n`, "server/db/x.server.ts")).toEqual([]);
  });

  it("[A34] refuses the clock, local-time dates and Luxon outside the time module", async () => {
    for (const code of [
      `export const X = Date.now();\n`,
      `export const X = new Date();\n`,
      `export const X = new Date(2026, 0, 1);\n`,
      `export const X = (d: Date) => d.getHours();\n`,
      `export const X = (d: Date) => d.setDate(1);\n`,
      `export const X = (d: Date) => d.toLocaleDateString();\n`,
      `export const X = Date.parse("2026-12-14");\n`,
      `export const X = new Date("2026-12-14T10:00");\n`,
      "export const X = (d: string) => new Date(`${d}T10:00`);\n",
      `import { DateTime } from "luxon";\nexport const X = DateTime;\n`,
    ]) {
      for (const file of ["server/booking/x.server.ts", "server/db/x.server.ts", "server/config/x.server.ts", "app/routes/x.tsx", "scripts/x.ts"]) {
        expect(has(await messages(code, file), "A34"), `${file}: ${code}`).toBe(true);
      }
      expect(await messages(code, "server/time/time.server.ts"), code).toEqual([]);
    }
    expect(await messages(`export const X = (d: Date) => d.toISOString() + new Date(0).getTime();\n`, "server/booking/x.server.ts")).toEqual([]);
  });

  it("[A35] refuses reading the environment outside the configuration module, however it is reached", async () => {
    for (const code of [`export const X = process.env.PORT;\n`, `export const X = process["env"];\n`, `const { env } = process;\nexport const X = env;\n`]) {
      expect(has(await messages(code, "server/http/x.server.ts"), "A35"), code).toBe(true);
      expect(has(await messages(code, "app/routes/x.tsx"), "A35"), code).toBe(true);
    }
    expect(await messages(`export const X = process.env.PORT;\n`, "server/config/x.server.ts")).toEqual([]);
  });

  it("[A37] refuses page code importing the data-access layer or a server module that is not *.server", async () => {
    expect(has(await messages(`import { db } from "../../server/db/pool.server";\nexport const X = db;\n`, "app/routes/x.tsx"), "A37")).toBe(true);
    expect(has(await messages(`import { x } from "../../server/domain/rules";\nexport const X = x;\n`, "app/routes/x.tsx"), "A37")).toBe(true);
    expect(await messages(`import { x } from "../../server/domain/rules.server";\nexport const X = x;\n`, "app/routes/x.tsx")).toEqual([]);
  });

  it("[A26] [A37] refuses page code importing the time module: the site zone and today are the domain's", async () => {
    expect(has(await messages(`import { siteZone } from "../../server/time/time.server";\nexport const X = siteZone;\n`, "app/routes/x.tsx"), "A37")).toBe(true);
  });
});
