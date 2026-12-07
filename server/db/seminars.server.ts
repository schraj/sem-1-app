// The seminars table: the programme, added by an administrator with SQL (S-04.02.01).
import type pg from "pg";
import { db } from "./pool.server";

export interface UpcomingSeminarRow {
  id: number;
  seminar_date: string;
  start_time: string;
  title: string;
  room: string;
  capacity: number;
  /** Active (not cancelled) bookings. */
  taken: number;
}

/**
 * The seminars dated on or after this date, by date and then by title in byte order (legacy's SQLite sorts text by its
 * bytes: capitals before lower case, accented letters after z), each with its count of active bookings.
 */
export async function upcomingSeminars(fromDate: string): Promise<UpcomingSeminarRow[]> {
  const { rows } = await db().query<UpcomingSeminarRow>(
    `SELECT s.id, s.seminar_date, s.start_time, s.title, s.room, s.capacity,
            (SELECT count(*) FROM signups g WHERE g.seminar_id = s.id AND g.cancelled_at IS NULL)::int AS taken
     FROM seminars s
     WHERE s.seminar_date >= $1
     ORDER BY s.seminar_date, s.title COLLATE "C"`,
    [fromDate],
  );
  return rows;
}

export interface SeminarRow {
  id: number;
  title: string;
  description: string;
  seminar_date: string;
  start_time: string;
  room: string;
  capacity: number;
}

const SEMINAR_COLUMNS = "id, title, description, seminar_date, start_time, room, capacity";

/** The seminar with this number, or null. */
export async function seminarById(id: number): Promise<SeminarRow | null> {
  const { rows } = await db().query<SeminarRow>(`SELECT ${SEMINAR_COLUMNS} FROM seminars WHERE id = $1`, [id]);
  return rows[0] ?? null;
}

/** DR-06: the longest wait for a seminar's lock before the booking ends in the error page. */
export const BOOKING_LOCK_TIMEOUT = "5s";

/**
 * The seminar with this number, locked for the rest of the transaction so that its bookings are decided one at a
 * time (A10); null when there is none. A wait longer than BOOKING_LOCK_TIMEOUT fails the transaction.
 */
export async function lockSeminarForBooking(tx: pg.PoolClient, id: number): Promise<SeminarRow | null> {
  await tx.query("SELECT set_config('lock_timeout', $1, true)", [BOOKING_LOCK_TIMEOUT]);
  const { rows } = await tx.query<SeminarRow>(`SELECT ${SEMINAR_COLUMNS} FROM seminars WHERE id = $1 FOR UPDATE`, [id]);
  return rows[0] ?? null;
}
