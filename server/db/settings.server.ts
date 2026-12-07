// The settings table (DR-08): one row per setting, read on every request.
import { db } from "./pool.server";

export async function readSettingRows(): Promise<Array<{ name: string; value: string }>> {
  const { rows } = await db().query<{ name: string; value: string }>("SELECT name, value FROM settings");
  return rows;
}
