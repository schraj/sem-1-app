// Replaces the four tables with sample data, in one transaction (S-04.03.08): either all of it is loaded or the old
// data stays. Test copies only; the script that calls this refuses to run unless told to (ALLOW_SAMPLE_DATA).
import { withTransaction } from "./pool.server";

export interface SampleData {
  settings: Readonly<Record<string, string>>;
  accounts: Array<{ email: string; passwordHash: string; name: string; department: string; active: boolean; createdAt: Date }>;
  seminars: Array<{ title: string; date: string; startTime: string; room: string; capacity: number; description: string }>;
  signups: Array<{ seminarId: number; accountId: number; name: string; dietary: string; cancelTokenHash: Buffer; createdAt: Date; cancelledAt: Date | null }>;
}

export async function replaceWithSampleData(data: SampleData): Promise<void> {
  await withTransaction(async (tx) => {
    await tx.query("TRUNCATE settings, accounts, seminars, signups RESTART IDENTITY");
    for (const [name, value] of Object.entries(data.settings)) {
      await tx.query("INSERT INTO settings (name, value) VALUES ($1, $2)", [name, value]);
    }
    for (const a of data.accounts) {
      await tx.query(
        "INSERT INTO accounts (email, password_hash, name, department, active, created_at) VALUES ($1, $2, $3, $4, $5, $6)",
        [a.email, a.passwordHash, a.name, a.department, a.active, a.createdAt],
      );
    }
    for (const s of data.seminars) {
      await tx.query(
        "INSERT INTO seminars (title, seminar_date, start_time, room, capacity, description) VALUES ($1, $2, $3, $4, $5, $6)",
        [s.title, s.date, s.startTime, s.room, s.capacity, s.description],
      );
    }
    for (const g of data.signups) {
      await tx.query(
        `INSERT INTO signups (seminar_id, account_id, name, dietary, cancel_token_hash, created_at, cancelled_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [g.seminarId, g.accountId, g.name, g.dietary, g.cancelTokenHash, g.createdAt, g.cancelledAt],
      );
    }
  });
}
