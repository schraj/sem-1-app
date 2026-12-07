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
 * The account a sign-in with this (already trimmed and lower-cased) address is for (A2): the lowest id whose address
 * is exactly this text, else the lowest id whose address equals it without regard to ASCII case. Read without a lock
 * and on a connection that is released before it returns, so that no connection is held while the password is
 * verified (A3).
 */
export async function accountForSignIn(email: string): Promise<SignInAccount | null> {
  const { rows } = await db().query<SignInAccount>(
    `SELECT id, name, password_hash, failed_logins, last_failed FROM accounts
     WHERE id = coalesce(
       (SELECT min(id) FROM accounts WHERE email = $1),
       (SELECT min(id) FROM accounts
        WHERE translate(email, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdefghijklmnopqrstuvwxyz') = $1))`,
    [email],
  );
  return rows[0] ?? null;
}

/**
 * The account as stored now, locked for the rest of the transaction, so that the attempts on one account record their
 * outcomes one at a time, each from the count the one before left (A3). Null for no id or no such account. The query
 * runs for a null id too (it matches no row), so every attempt makes the same round trips whether or not its address
 * belongs to an account (A2).
 */
export async function lockAccount(tx: pg.PoolClient, id: number | null): Promise<SignInAccount | null> {
  const { rows } = await tx.query<SignInAccount>(
    "SELECT id, name, password_hash, failed_logins, last_failed FROM accounts WHERE id = $1 FOR UPDATE",
    [id],
  );
  return rows[0] ?? null;
}

/** A wrong password: the count it brings the account to, and when (legacy's login.php:24-25; D-22 for the count). */
export async function recordWrongPassword(tx: pg.PoolClient, id: number, failedLogins: number, at: Date): Promise<void> {
  await tx.query("UPDATE accounts SET failed_logins = $2, last_failed = $3 WHERE id = $1", [id, failedLogins, at]);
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
