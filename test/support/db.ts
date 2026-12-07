// A fresh, migrated database for one test file, on the server at DB_SERVER_URL (CI's service container, or the local
// compose.dev.yml server). Each test file gets its own, so files run side by side.
import { randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import pg from "pg";
import { runner } from "node-pg-migrate";

export const DB_SERVER_URL = process.env.DB_SERVER_URL ?? "postgres://seminars:seminars-local-only@localhost:55432/postgres";

/** The environment every server module and script needs, pointing at this database. */
export function testEnv(databaseUrl: string): Record<string, string> {
  return {
    DATABASE_URL: databaseUrl,
    SESSION_SECRET: "test-only-session-secret-0123456789abcdef",
    SITE_URL: "http://localhost:3000/",
    SMTP_HOST: "localhost",
  };
}

export interface TestDb {
  url: string;
  /** A client on this database, for the test's own reads and writes (as an administrator's SQL would). */
  sql: pg.Client;
  drop(): Promise<void>;
}

async function admin(statement: string): Promise<void> {
  const c = new pg.Client({ connectionString: DB_SERVER_URL });
  await c.connect();
  try {
    await c.query(statement);
  } finally {
    await c.end();
  }
}

/** Creates a database with every migration applied. */
export async function freshDb(): Promise<TestDb> {
  const name = `seminars_test_${randomBytes(6).toString("hex")}`;
  await admin(`CREATE DATABASE ${name}`);
  const url = `${DB_SERVER_URL.replace(/\/[^/]*$/, "")}/${name}`;
  await runner({ databaseUrl: url, dir: "migrations", migrationsTable: "pgmigrations", direction: "up", count: Infinity, log: () => undefined });
  const sql = new pg.Client({ connectionString: url });
  await sql.connect();
  return {
    url,
    sql,
    async drop() {
      await sql.end();
      await admin(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
    },
  };
}

/** Runs a script under scripts/ as an administrator would, with this environment and standard input. */
export function runScript(script: string, args: string[], env: Record<string, string>, input = "") {
  const r = spawnSync(process.execPath, ["--import", "tsx", `scripts/${script}.ts`, ...args], {
    env: { PATH: process.env.PATH ?? "", ...env },
    input,
    encoding: "utf8",
    timeout: 60_000,
  });
  return { status: r.status, stdout: r.stdout, stderr: r.stderr };
}
