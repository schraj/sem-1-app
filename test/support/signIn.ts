// Helpers for the sign-in tests: accounts with known passwords, attempts through the application, the page compared.
import argon2 from "argon2";
import request from "supertest";
import type { TestDb } from "./db";

export async function addAccount(db: TestDb, email: string, password: string, name: string, over: Record<string, unknown> = {}) {
  const hash = password === "" ? "" : await argon2.hash(password, { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 });
  const cols = { email, password_hash: hash, name, ...over };
  const { rows } = await db.sql.query(
    `INSERT INTO accounts (${Object.keys(cols).join(", ")}) VALUES (${Object.keys(cols).map((_, i) => `$${i + 1}`).join(", ")}) RETURNING id`,
    Object.values(cols),
  );
  return rows[0].id as number;
}

/** A sign-in attempt through the application, from `request(app)` or a `request.agent(app)` that keeps cookies. */
export function attempt(client: { post(url: string): request.Test }, fields: Record<string, string>, opts: { url?: string; headers?: Record<string, string> } = {}) {
  let req = client.post(opts.url ?? "/sign-in").type("form");
  for (const [k, v] of Object.entries(opts.headers ?? {})) req = req.set(k, v);
  return req.send(fields);
}

/** The page with what differs between any two responses (the per-response nonce) blanked. */
export function comparable(html: string): string {
  return html.replace(/nonce="[^"]*"/g, 'nonce=""').replace(/"nonce","[^"]*"/g, '"nonce",""');
}

/** Who the page's header says is signed in ("" when nobody). */
export function signedInName(html: string): string {
  return /Signed in as (?:<!-- -->)?([^<|]*?)(?:<!-- -->)? \|/.exec(html)?.[1] ?? "";
}

export const FAILED = "Sorry, that email address and password do not match our records.";
