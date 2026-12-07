// What the application says when it starts: where it listens and the origin forms must come from (A8), and the
// warnings an operator needs before the first request (A6).
import type { Config } from "./config.server";

export interface StartupMessages {
  info: string[];
  warnings: string[];
}

export function startupMessages(cfg: Config): StartupMessages {
  const server = cfg.production ? "listening" : "development server listening";
  const info = [`${server} on port ${cfg.port}; site address origin ${cfg.siteOrigin}`];
  const warnings: string[] = [];
  // A6: the cookie is Secure on an https site; behind a proxy that ends TLS, express-session sets it only when it
  // trusts that proxy's X-Forwarded-Proto, so without one nobody stays signed in.
  if (new URL(cfg.siteUrl).protocol === "https:" && (cfg.trustProxy === false || cfg.trustProxy === 0)) {
    warnings.push(
      "SITE_URL is https and no proxy is trusted (TRUST_PROXY): the session cookie may not be set, and members " +
        "would not stay signed in. Behind a proxy that ends TLS, set TRUST_PROXY to its address or hop count.",
    );
  }
  return { info, warnings };
}
