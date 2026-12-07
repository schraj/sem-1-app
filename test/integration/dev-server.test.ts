// The development server as the README starts it (`npm run dev`): it must serve the pages. Nothing else runs this
// path: CI and the end-to-end runs use the production build, and the other integration tests load the application
// through Vite themselves.
import { spawn, type ChildProcess } from "node:child_process";
import { createServer } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { freshDb, testEnv, type TestDb } from "../support/db";

let db: TestDb;
let child: ChildProcess | undefined;
let port = 0;
let output = "";

const freePort = () =>
  new Promise<number>((resolve, reject) => {
    const s = createServer();
    s.once("error", reject);
    s.listen(0, "127.0.0.1", () => {
      const p = (s.address() as { port: number }).port;
      s.close(() => resolve(p));
    });
  });

beforeAll(async () => {
  db = await freshDb();
  await db.sql.query(`INSERT INTO settings (name, value) VALUES ('site_name', 'sem-1-dev Site'), ('contact_email', 'sem-1-dev@example.org')`);
  port = await freePort();
  const env = { ...process.env, ...testEnv(db.url), PORT: String(port), SITE_URL: `http://localhost:${port}/` } as NodeJS.ProcessEnv;
  delete env.NODE_ENV;
  delete env.NODE_OPTIONS;
  delete env.VITEST;
  // Its own process group, so stopping it stops npm and the node process npm started.
  child = spawn("npm", ["run", "--silent", "dev"], { env, stdio: ["ignore", "pipe", "pipe"], detached: true });
  child.stdout?.on("data", (d) => (output += d));
  child.stderr?.on("data", (d) => (output += d));
  const deadline = Date.now() + 30_000;
  while (!/listening on port/.test(output)) {
    if (child.exitCode !== null) throw new Error(`npm run dev exited: ${output}`);
    if (Date.now() > deadline) throw new Error(`npm run dev did not start in 30 s: ${output}`);
    await new Promise((r) => setTimeout(r, 200));
  }
}, 60_000);

afterAll(async () => {
  if (child?.pid && child.exitCode === null) {
    const exited = new Promise((r) => child!.once("exit", r));
    process.kill(-child.pid, "SIGTERM");
    await exited;
  }
  await db?.drop();
});

describe("the development server", () => {
  it("npm run dev serves the sign-in page and the seminar list", async () => {
    for (const path of ["/sign-in", "/"]) {
      const res = await fetch(`http://localhost:${port}${path}`, { redirect: "manual" });
      expect(res.status, `${path}: ${output.slice(-500)}`).toBe(200);
    }
  }, 60_000);
});
