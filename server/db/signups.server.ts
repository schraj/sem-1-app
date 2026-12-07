// The signups table: the bookings (A9, A12, A13). Rows are added by a booking and later marked cancelled; never deleted.
import type pg from "pg";
import { db } from "./pool.server";

/** The partial unique index that refuses a second active booking by one account on one seminar (A9). */
const ONE_ACTIVE = "signups_one_active_idx";

/** Whether this account has a booking on this seminar that is not cancelled. */
export async function hasActiveBooking(tx: pg.PoolClient, seminarId: number, accountId: number): Promise<boolean> {
  const { rows } = await tx.query(
    "SELECT 1 FROM signups WHERE seminar_id = $1 AND account_id = $2 AND cancelled_at IS NULL LIMIT 1",
    [seminarId, accountId],
  );
  return rows.length > 0;
}

/** The number of bookings on this seminar that are not cancelled. */
export async function countActiveBookings(tx: pg.PoolClient, seminarId: number): Promise<number> {
  const { rows } = await tx.query<{ n: number }>(
    "SELECT count(*)::int AS n FROM signups WHERE seminar_id = $1 AND cancelled_at IS NULL",
    [seminarId],
  );
  return rows[0]!.n;
}

export interface NewBooking {
  seminarId: number;
  accountId: number;
  /** The account's name at the moment of booking. */
  name: string;
  dietary: string;
  /** The SHA-256 of the cancel token; the token itself is never stored (A11). */
  cancelTokenHash: Buffer;
  createdAt: Date;
}

export async function insertBooking(tx: pg.PoolClient, b: NewBooking): Promise<void> {
  await tx.query(
    "INSERT INTO signups (seminar_id, account_id, name, dietary, cancel_token_hash, created_at) VALUES ($1, $2, $3, $4, $5, $6)",
    [b.seminarId, b.accountId, b.name, b.dietary, b.cancelTokenHash, b.createdAt],
  );
}

/** Whether a failed write was the database refusing a second active booking (A9). */
export function isSecondActiveBooking(err: unknown): boolean {
  const e = err as { code?: unknown; constraint?: unknown } | null;
  return e?.code === "23505" && e.constraint === ONE_ACTIVE;
}

/** What the cancel page shows of an active booking: the name recorded on it and its seminar. */
export interface CancellableBooking {
  name: string;
  title: string;
  seminar_date: string;
  start_time: string;
}

/**
 * The active booking whose cancel token has this hash and whose seminar still exists, or null (A11; a booking whose
 * seminar was removed is not found, as legacy's join finds none).
 */
export async function activeBookingByTokenHash(hash: Buffer): Promise<CancellableBooking | null> {
  const { rows } = await db().query<CancellableBooking>(
    `SELECT g.name, s.title, s.seminar_date, s.start_time
     FROM signups g JOIN seminars s ON s.id = g.seminar_id
     WHERE g.cancel_token_hash = $1 AND g.cancelled_at IS NULL`,
    [hash],
  );
  return rows[0] ?? null;
}

/**
 * Marks the active booking whose cancel token has this hash, and whose seminar still exists, cancelled at this moment,
 * in one statement; the row is kept (A12). Returns its seminar's title, or null when no active booking matched (one
 * already cancelled keeps its first cancel time).
 */
export async function cancelBookingByTokenHash(hash: Buffer, at: Date): Promise<{ title: string } | null> {
  const { rows } = await db().query<{ title: string }>(
    `UPDATE signups g SET cancelled_at = $2
     FROM seminars s
     WHERE s.id = g.seminar_id AND g.cancel_token_hash = $1 AND g.cancelled_at IS NULL
     RETURNING s.title`,
    [hash, at],
  );
  return rows[0] ?? null;
}
