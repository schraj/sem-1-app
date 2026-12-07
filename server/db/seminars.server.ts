// The seminars table: the programme, added by an administrator with SQL (S-04.02.01).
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
