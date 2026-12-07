// Types of what server.ts puts into the load context.
import type { Pool } from "pg";

export interface SessionApi {
  /** current user id, or undefined */
  userId(): number | undefined;
  /** session.regenerate(), then store the user id */
  signIn(userId: number): Promise<void>;
  /** session.destroy() and clear the cookie */
  signOut(): Promise<void>;
  /** store something in the (anonymous) session, so it exists before sign-in */
  noteVisit(): void;
  /** session id, for the spike's checks only */
  id(): string | undefined;
}

declare module "react-router" {
  interface AppLoadContext {
    session: SessionApi;
    db: Pool;
    cspNonce: string;
    noScripts: boolean;
  }
}
export {};
