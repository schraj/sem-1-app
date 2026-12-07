// The server build's entry (vite.config.ts): the Express middleware that is the same for every request, then React
// Router's handler. Bundled with the pages, so there is one database pool and one set of context keys.
import path from "node:path";
import express from "express";
import { createRequestHandler } from "@react-router/express";
import { RouterContextProvider } from "react-router";
import { renderFailurePage } from "../app/failurePage";
import { clientAddressContext, nonceContext, redirectLocationContext, sessionContext } from "../app/context";
import { startSignInLimitPrune } from "./auth/addressLimit.server";
import { config } from "./config/config.server";
import { bodyLimit } from "./http/bodyLimit.server";
import { crossSiteCheck } from "./http/crossSite.server";
import { assetNotFound, errorHandler } from "./http/errors.server";
import { health } from "./http/health.server";
import { legacyPageRedirects } from "./http/legacyAddresses.server";
import { securityHeaders } from "./http/headers.server";
import { redirectLocation, type RedirectLocation } from "./http/redirectLocation.server";
import { slashRedirect } from "./http/slashes.server";
import { requestLog } from "./http/requestLog.server";
import { sessionApi, sessionMiddleware } from "./session/session.server";

export function createApp(opts: { staticDir?: string; devServerConnect?: string } = {}) {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", config().trustProxy);
  app.use(securityHeaders({ devServerConnect: opts.devServerConnect, https: config().siteOrigin.startsWith("https:") }));
  app.use(requestLog());
  app.use(slashRedirect());
  app.use(bodyLimit());
  app.use(crossSiteCheck(config().siteOrigin));
  // Health needs no session and sets no cookie, so it comes before the session (A20).
  app.get("/health", health());
  // Bookmarks of legacy's three pages, before the session so a redirect sets no cookie (DR-15).
  app.use(legacyPageRedirects());
  if (opts.staticDir) {
    app.use("/assets", express.static(path.join(opts.staticDir, "assets"), { immutable: true, maxAge: "1y" }));
    // A missing asset is a 404 here, not a page request: it never reaches the session or React Router.
    app.use("/assets", assetNotFound());
    app.use(express.static(opts.staticDir, { maxAge: "1h", index: false }));
  }
  app.use(sessionMiddleware());
  startSignInLimitPrune();
  app.use(redirectLocation());
  // React Router last. Express parses no body: React Router reads the request stream itself.
  app.all(
    "/{*path}",
    createRequestHandler({
      build: () => import("virtual:react-router/server-build"),
      getLoadContext: (req, res) =>
        new RouterContextProvider(
          new Map<unknown, unknown>([
            [sessionContext, sessionApi(req, res)],
            [nonceContext, res.locals.cspNonce as string],
            [clientAddressContext, req.ip ?? ""],
            [redirectLocationContext, res.locals.redirectLocation as RedirectLocation],
          ]) as never,
        ),
    }),
  );
  app.use(errorHandler(renderFailurePage));
  return app;
}
