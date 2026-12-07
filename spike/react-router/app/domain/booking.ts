// Plain domain module (no .server suffix). Imported only by loaders/actions.
// The marker and node:crypto let the spike check it never reaches the client bundle.
import { randomUUID } from "node:crypto";
import type { Pool } from "pg";

export const DOMAIN_MARKER = "DOMAIN_MARKER_booking_ts_7f3a";

export interface Seminar { id: number; title: string; places: number }

export async function listSeminars(db: Pool): Promise<Seminar[]> {
  const r = await db.query("select id, title, places from seminars order by id");
  return r.rows;
}

export async function getSeminar(db: Pool, id: number): Promise<Seminar | undefined> {
  const r = await db.query("select id, title, places from seminars where id = $1", [id]);
  return r.rows[0];
}

export async function book(db: Pool, seminarId: number, name: string) {
  if (!name.trim()) return { ok: false as const, error: "Please enter your name." };
  const ref = `${DOMAIN_MARKER.slice(0, 0)}${randomUUID().slice(0, 8)}`;
  await db.query("insert into bookings (seminar_id, name, ref) values ($1, $2, $3)", [seminarId, name, ref]);
  return { ok: true as const, ref };
}
