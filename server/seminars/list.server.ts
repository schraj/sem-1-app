// The list of upcoming seminars (F-02.01).
import { upcomingSeminars } from "../db/seminars.server";
import { listDate, today } from "../time/time.server";

export interface ListedSeminar {
  number: number;
  /** As the list writes it: "Mon 14 Dec 2026". */
  date: string;
  time: string;
  title: string;
  room: string;
  /** No place left: the active bookings have reached or passed the capacity (a full seminar still takes one more, B-09). */
  full: boolean;
  /** Places left while not full. */
  placesLeft: number;
}

/** Every seminar dated today or later in the site zone (A26), in legacy's order. */
export async function listSeminars(zone: string): Promise<ListedSeminar[]> {
  const rows = await upcomingSeminars(today(zone));
  return rows.map((r) => ({
    number: r.id,
    date: listDate(r.seminar_date),
    time: r.start_time,
    title: r.title,
    room: r.room,
    full: r.taken >= r.capacity,
    placesLeft: r.capacity - r.taken,
  }));
}
