// The database half of health (A20): whether PostgreSQL answers a query now.
import { db } from "./pool.server";

export async function databaseAnswers(): Promise<boolean> {
  try {
    await db().query("SELECT 1");
    return true;
  } catch {
    return false;
  }
}
