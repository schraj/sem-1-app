// The one database pool and the one way to run a transaction (A32, A33). Only modules under server/db/ issue queries.
import pg from "pg";
import { config } from "../config/config.server";

// A `date` column (a seminar's date) arrives as its `YYYY-MM-DD` text, never as a Date in the server's zone (DR-09).
pg.types.setTypeParser(pg.types.builtins.DATE, (text) => text);

let pool: pg.Pool | undefined;

/** The process's pool, created on first use. */
export function db(): pg.Pool {
  if (!pool) {
    // A database that does not answer fails a request after 5 s instead of holding it (A21).
    pool = new pg.Pool({ connectionString: config().databaseUrl, max: 10, connectionTimeoutMillis: 5_000 });
    // Without a listener, an idle client's error (a database restart) would stop the process.
    pool.on("error", (err) => console.error(`database pool error: ${err.message}`));
  }
  return pool;
}

/** Ends the pool, so a script can exit. */
export async function closeDb(): Promise<void> {
  await pool?.end();
  pool = undefined;
}

/** Runs `work` in one transaction that is always ended: committed when it returns, rolled back when it throws. */
export async function withTransaction<T>(work: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await db().connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

// The network errors of a server that cannot be reached, and PostgreSQL's own refusals of a connection: class 08
// (connection exception), class 28 (authorization), a server shutting down or starting (57P01-57P03), and a database
// that does not exist (3D000). Any other error is a failure of the request, not of the database's availability.
const UNREACHABLE_NET = new Set(["ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN", "ETIMEDOUT", "EHOSTUNREACH", "ENETUNREACH", "ECONNRESET", "EPIPE"]);
const UNREACHABLE_SQLSTATE = /^(08|28)|^(57P01|57P02|57P03|3D000)$/;
const UNREACHABLE_MESSAGE = /timeout exceeded when trying to connect|Connection terminated/;

/** Whether this error means PostgreSQL could not be reached or would not take a connection (A21). */
export function isDatabaseUnreachable(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const code = (err as { code?: unknown }).code;
  if (typeof code === "string" && (UNREACHABLE_NET.has(code) || UNREACHABLE_SQLSTATE.test(code))) return true;
  if (UNREACHABLE_MESSAGE.test(err.message)) return true;
  // Connecting to a name with several addresses fails with one error per address.
  return err instanceof AggregateError && err.errors.some(isDatabaseUnreachable);
}
