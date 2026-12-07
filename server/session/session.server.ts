// Server-side sessions in PostgreSQL (DR-05). Pages reach the session only through the SessionApi in React Router's
// load context, so there is one session mechanism.
import type { Request, Response, RequestHandler } from "express";
import session from "express-session";
import connectPgSimple from "connect-pg-simple";
import { config } from "../config/config.server";
import { db } from "../db/pool.server";

/** DR-05: a session ends after this many seconds without a request. */
export const SESSION_IDLE_SECONDS = 1440;
export const SESSION_COOKIE = "sid";
/** How often ended sessions are deleted from the store (A19: a session row is kept until the session ends). */
export const SESSION_PRUNE_SECONDS = 60;

declare module "express-session" {
  interface SessionData {
    accountId: number;
    name: string;
  }
}

export interface SignedIn {
  accountId: number;
  name: string;
}

export interface SessionApi {
  /** The signed-in account, or null. */
  current(): SignedIn | null;
  /** Signs in with a new session identifier (A5). */
  signIn(who: SignedIn): Promise<void>;
  /** Deletes the session on the server and clears the cookie (A5). */
  signOut(): Promise<void>;
}

export function sessionMiddleware(): RequestHandler {
  const PgStore = connectPgSimple(session);
  // Ended sessions are deleted every SESSION_PRUNE_SECONDS exactly; the store would otherwise pick 50-150% of it at
  // random (connect-pg-simple's pruneSessionRandomizedInterval, which its type definitions do not list).
  const storeOptions = {
    pool: db(),
    tableName: "session",
    createTableIfMissing: false,
    ttl: SESSION_IDLE_SECONDS,
    pruneSessionInterval: SESSION_PRUNE_SECONDS,
    pruneSessionRandomizedInterval: false,
  };
  return session({
    store: new PgStore(storeOptions),
    name: SESSION_COOKIE,
    secret: config().sessionSecret,
    resave: false,
    saveUninitialized: true, // every first visit gets a cookie, signed in or not (A6, S-04.03.04)
    rolling: false,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      secure: new URL(config().siteUrl).protocol === "https:",
      path: "/",
      // no maxAge: the cookie ends with the browser (A6)
    },
  });
}

export function sessionApi(req: Request, res: Response): SessionApi {
  return {
    current() {
      const s = req.session;
      return s?.accountId !== undefined && s.name !== undefined ? { accountId: s.accountId, name: s.name } : null;
    },
    signIn(who) {
      return new Promise((resolve, reject) =>
        req.session.regenerate((err) => {
          if (err) return reject(err);
          req.session.accountId = who.accountId;
          req.session.name = who.name;
          resolve();
        }),
      );
    },
    signOut() {
      return new Promise((resolve, reject) =>
        req.session.destroy((err) => {
          if (err) return reject(err);
          res.clearCookie(SESSION_COOKIE, { path: "/" });
          resolve();
        }),
      );
    },
  };
}
