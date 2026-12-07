// Typed keys for what the Express host hands to loaders and actions. The host takes these key objects from the
// server build (entry.server.tsx re-exports them), so both sides use the same ones.
import { createContext } from "react-router";
import type { SessionApi } from "../server/session/session.server";
import type { Settings } from "../server/settings/settings.server";

export const sessionContext = createContext<SessionApi>();
/** The response's script nonce (A18). */
export const nonceContext = createContext<string>();
/** The site settings, read once per request by the root middleware (A27). */
export const settingsContext = createContext<Settings>();
