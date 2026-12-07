// The accounts table: staff accounts, added by an administrator with SQL (S-04.02.03).
import type pg from "pg";
import { db } from "./pool.server";

/** Stores this hash on every account whose address is exactly this text; returns how many were changed. */
export async function setPasswordHash(email: string, passwordHash: string): Promise<number> {
  const { rowCount } = await db().query("UPDATE accounts SET password_hash = $2 WHERE email = $1", [email, passwordHash]);
  return rowCount ?? 0;
}

export interface SignInAccount {
  id: number;
  name: string;
  password_hash: string;
  failed_logins: number;
  last_failed: Date | null;
}

/**
 * The account a sign-in with this (already trimmed and lower-cased) address is for, locked for the rest of the
 * transaction so that attempts on one account are decided one at a time (A3): the lowest id whose address is exactly
 * this text, else the lowest id whose address equals it without regard to ASCII case (A2).
 */
export async function lockAccountForSignIn(tx: pg.PoolClient, email: string): Promise<SignInAccount | null> {
  const { rows } = await tx.query<SignInAccount>(
    `SELECT id, name, password_hash, failed_logins, last_failed FROM accounts
     WHERE id = coalesce(
       (SELECT min(id) FROM accounts WHERE email = $1),
       (SELECT min(id) FROM accounts
        WHERE translate(email, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdefghijklmnopqrstuvwxyz') = $1))
     FOR UPDATE`,
    [email],
  );
  return rows[0] ?? null;
}

/** A wrong password: one more on the count, and when (legacy's login.php:24-25). */
export async function recordWrongPassword(tx: pg.PoolClient, id: number, at: Date): Promise<void> {
  await tx.query("UPDATE accounts SET failed_logins = failed_logins + 1, last_failed = $2 WHERE id = $1", [id, at]);
}

/** A successful sign-in: the count cleared, and when (legacy's login.php:30-31). */
export async function recordSignIn(tx: pg.PoolClient, id: number, at: Date): Promise<void> {
  await tx.query("UPDATE accounts SET failed_logins = 0, last_login = $2 WHERE id = $1", [id, at]);
}

export interface BookingAccount {
  id: number;
  name: string;
  email: string;
}

/** The account as recorded now (legacy's current_account(), includes/common.php:43-49 at cd6344d), or null. */
export async function accountById(id: number): Promise<BookingAccount | null> {
  const { rows } = await db().query<BookingAccount>("SELECT id, name, email FROM accounts WHERE id = $1", [id]);
  return rows[0] ?? null;
}
