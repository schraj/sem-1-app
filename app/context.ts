// Typed keys for what the Express host hands to loaders and actions. The host takes these key objects from the
// server build (entry.server.tsx re-exports them), so both sides use the same ones.
import { createContext } from "react-router";
import type { SessionApi } from "../server/session/session.server";
import type { Settings } from "../server/settings/settings.server";
import type { RedirectLocation } from "../server/http/redirectLocation.server";

export const sessionContext = createContext<SessionApi>();
/** The response's script nonce (A18). */
export const nonceContext = createContext<string>();
/** The site settings, read once per request by the root middleware (A27). */
export const settingsContext = createContext<Settings>();
/** The client address of the request, as Express reads it with the configured trusted proxies (A4). */
export const clientAddressContext = createContext<string>();
/** Sends a redirect's Location exactly as given, unresolved (the destination after sign-in, A7). */
export const redirectLocationContext = createContext<RedirectLocation>();
/**
 * Set by the error hook (entry.server.tsx) when a loader or action failed because the database cannot be reached; the
 * root middleware then answers with the database sentence instead of the page (A21).
 */
export const databaseFailureContext = createContext<{ error: unknown } | null>(null);
