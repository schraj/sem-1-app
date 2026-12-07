// The accounts table: staff accounts, added by an administrator with SQL (S-04.02.03).
import { db } from "./pool.server";

/** Stores this hash on every account whose address is exactly this text; returns how many were changed. */
export async function setPasswordHash(email: string, passwordHash: string): Promise<number> {
  const { rowCount } = await db().query("UPDATE accounts SET password_hash = $2 WHERE email = $1", [email, passwordHash]);
  return rowCount ?? 0;
}
