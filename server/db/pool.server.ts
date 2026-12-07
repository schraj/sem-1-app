// The one database pool and the one way to run a transaction (A32, A33). Only modules under server/db/ issue queries.
import pg from "pg";
import { config } from "../config/config.server";

// A `date` column (a seminar's date) arrives as its `YYYY-MM-DD` text, never as a Date in the server's zone (DR-09).
pg.types.setTypeParser(pg.types.builtins.DATE, (text) => text);

let pool: pg.Pool | undefined;

/**
 * How long a query may wait for an answer on an open connection before it fails and the database counts as not
 * available (A21). Longer than the booking's lock wait (DR-06), so a lock wait ends with its own error first.
 */
export const QUERY_LIMIT_MS = 10_000;

/** How long opening a connection may take before it fails and the database counts as not available (A21). */
export const CONNECT_LIMIT_MS = 5_000;

/** The process's pool, created on first use. */
export function db(): pg.Pool {
  if (!pool) {
    // A database that does not answer fails a request instead of holding it (A21): opening a connection within
    // CONNECT_LIMIT_MS, and each query within QUERY_LIMIT_MS on an open one.
    pool = new pg.Pool({ connectionString: config().databaseUrl, max: 10, connectionTimeoutMillis: CONNECT_LIMIT_MS, query_timeout: QUERY_LIMIT_MS });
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

/** Whether a query failed because it got no answer within QUERY_LIMIT_MS (the message node-postgres gives it). */
export function passedQueryLimit(err: unknown): boolean {
  return err instanceof Error && err.message === "Query read timeout";
}

/** Runs `work` in one transaction that is always ended: committed when it returns, rolled back when it throws. */
export async function withTransaction<T>(work: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await db().connect();
  // A connection lost while the transaction holds it fails the query in progress, and node-postgres also emits the
  // loss on the client: without a listener that would stop the process.
  const lost = () => undefined;
  client.on("error", lost);
  let result: T;
  try {
    await client.query("BEGIN");
    result = await work(client);
    await client.query("COMMIT");
  } catch (err) {
    // A query past its limit leaves a connection that may still owe an answer: asking it to roll back would wait as
    // long again, so it is only discarded (the database ends the transaction when the connection closes).
    if (!passedQueryLimit(err)) await client.query("ROLLBACK").catch(() => undefined);
    client.off("error", lost);
    client.release(err instanceof Error ? err : new Error(String(err)));
    throw err;
  }
  client.off("error", lost);
  client.release();
  return result;
}
