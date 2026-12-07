// The database half of health (A20): whether PostgreSQL answers a query now, within a time limit of its own.
import type pg from "pg";
import { CONNECT_LIMIT_MS, db } from "./pool.server";

/**
 * The longest the database check may take, getting a connection and the query together, in milliseconds. Past it the
 * database counts as failing. It is the pool's limit on opening a connection (5 s, the same as the booking's lock wait,
 * DR-06, and the relay's connect wait, DR-07), so a connection the pool is still allowed to open never outlasts it.
 */
export const DATABASE_CHECK_LIMIT_MS = CONNECT_LIMIT_MS;

/**
 * Runs `SELECT 1` on a pooled connection, with the time limits every query has: the pool's limit on opening a
 * connection (the same as this limit), then pg's own limit on the query, set to what is left of this one. A query
 * still unanswered at its limit fails, and its connection is destroyed, never handed back to the pool, as a
 * transaction's is (A21).
 */
export async function databaseAnswers(limitMs: number = DATABASE_CHECK_LIMIT_MS): Promise<boolean> {
  const started = performance.now();
  let client: pg.PoolClient;
  try {
    client = await db().connect();
  } catch {
    return false;
  }
  // A connection lost while this check holds it fails the query, and node-postgres also emits the loss on the client.
  const lost = () => undefined;
  client.on("error", lost);
  const left = Math.floor(limitMs - (performance.now() - started));
  if (left <= 0) {
    client.off("error", lost);
    client.release();
    return false;
  }
  try {
    // node-postgres reads `query_timeout` from a query's own config too (client.js); its types list it on the pool only.
    const check: pg.QueryConfig & { query_timeout: number } = { text: "SELECT 1", query_timeout: left };
    await client.query(check);
  } catch (err) {
    client.off("error", lost);
    client.release(err as Error);
    return false;
  }
  client.off("error", lost);
  client.release();
  return true;
}
