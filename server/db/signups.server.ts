// The signups table: the bookings (A9, A12, A13). Rows are added by a booking and later marked cancelled; never deleted.
import type pg from "pg";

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
