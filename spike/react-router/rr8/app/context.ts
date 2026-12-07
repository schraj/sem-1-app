// v8: context is always a RouterContextProvider; values are typed context keys.
import { createContext } from "react-router";
import type { Pool } from "pg";

export interface SessionApi {
  userId(): number | undefined;
  signIn(userId: number): Promise<void>;
  signOut(): Promise<void>;
  noteVisit(): void;
  id(): string | undefined;
}

export const sessionContext = createContext<SessionApi>();
export const dbContext = createContext<Pool>();
export const renderContext = createContext<{ cspNonce: string; noScripts: boolean }>();
/** set by handleError when a loader/action threw DatabaseUnavailableError */
export const dbDownContext = createContext<boolean>(false);
