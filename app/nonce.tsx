import { createContext, useContext } from "react";

// On the server, entry.server.tsx provides the response's nonce. In the browser the nonce attribute is hidden, so it is
// read back from the first script's property, so that <Links> renders the same value on both sides.
const browserNonce =
  typeof document === "undefined"
    ? undefined
    : (document.querySelector("script[nonce]") as HTMLScriptElement | null)?.nonce || undefined;

export const NonceContext = createContext<string | undefined>(browserNonce);
export const useNonce = () => useContext(NonceContext);
