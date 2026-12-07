// The database half of health (A20): whether PostgreSQL answers a query now, within a time limit of its own.
import type pg from "pg";
import { db } from "./pool.server";

/**
 * The longest the database check may take, getting a connection and the query together, in milliseconds. Past it the
 * database counts as failing. (5 s, the same as the booking's lock wait, DR-06, and the relay's connect wait, DR-07.)
 */
export const DATABASE_CHECK_LIMIT_MS = 5_000;

/**
 * Runs `SELECT 1` on a pooled connection. A connection whose query is still unanswered at the limit is destroyed, never
 * handed back to the pool, so a database that stops answering on an open connection cannot keep it.
 */
export async function databaseAnswers(limitMs: number = DATABASE_CHECK_LIMIT_MS): Promise<boolean> {
  let timedOut = false;
  let inUse: pg.PoolClient | undefined;
  const check = (async () => {
    const client = await db().connect();
    if (timedOut) {
      // The connection came after the limit: it was never used, so it may go back to the pool.
      client.release();
      return false;
    }
    inUse = client;
    try {
      await client.query("SELECT 1");
    } catch (err) {
      // Destroyed at the limit already, or failed: a failed connection is destroyed, not handed back.
      if (!timedOut) client.release(err as Error);
      return false;
    } finally {
      inUse = undefined;
    }
    if (timedOut) return false;
    client.release();
    return true;
  })().catch(() => false);

  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<false>((resolve) => {
    timer = setTimeout(() => {
      timedOut = true;
      inUse?.release(new Error("the database did not answer the health check in time"));
      resolve(false);
    }, limitMs);
  });
  try {
    return await Promise.race([check, limit]);
  } finally {
    clearTimeout(timer);
  }
}
