import { createContext, useContext } from "react";

// Server: entry.server.tsx provides the per-request nonce and the no-scripts switch.
// Client: no provider -> defaults; the browser hides nonce attributes anyway.
// On the client, the nonce is read back from the DOM property (the attribute is hidden by the browser),
// so <Links nonce> renders the same value on both sides.
const clientNonce = typeof document === "undefined" ? undefined : (document.querySelector("script[nonce]") as HTMLScriptElement | null)?.nonce || undefined;
export const RenderContext = createContext<{ nonce?: string; noScripts: boolean }>({ nonce: clientNonce, noScripts: false });
export const useRenderContext = () => useContext(RenderContext);
