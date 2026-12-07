// The settings table (DR-08): one row per setting, read on every request.
import { db } from "./pool.server";

export async function readSettingRows(): Promise<Array<{ name: string; value: string }>> {
  const { rows } = await db().query<{ name: string; value: string }>("SELECT name, value FROM settings");
  return rows;
}

/** Inserts the rows that are missing and leaves every existing row as it is (A28); returns the names inserted. */
export async function insertMissingSettings(values: Readonly<Record<string, string>>): Promise<string[]> {
  const names = Object.keys(values);
  const { rows } = await db().query<{ name: string }>(
    `INSERT INTO settings (name, value)
     SELECT * FROM unnest($1::text[], $2::text[])
     ON CONFLICT (name) DO NOTHING
     RETURNING name`,
    [names, names.map((n) => values[n])],
  );
  return rows.map((r) => r.name);
}
