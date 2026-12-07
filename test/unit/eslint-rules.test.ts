// The project's lint rules (eslint.config.js) catch what they are for: A31, A32, A35 and A37.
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
});
