// Another site cannot sign a member in, book or cancel for them (A8, QR-24; B-06 and B-16 fixed). Every form
// submission is checked here, before the session and before React Router, pages and their data requests alike.
import type { RequestHandler } from "express";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
export const CROSS_SITE_REFUSAL = "Forbidden: this form was sent from another site.";

/** Refuses a submission whose Origin is not the site's own (null included) or that the browser marks as from another site. */
export function crossSiteCheck(siteOrigin: string): RequestHandler {
  return (req, res, next) => {
    if (SAFE_METHODS.has(req.method)) return next();
    const origin = req.get("origin");
    const fetchSite = req.get("sec-fetch-site");
    if ((origin !== undefined && origin !== siteOrigin) || fetchSite === "cross-site" || fetchSite === "same-site") {
      res.status(403).type("text/plain").send(`${CROSS_SITE_REFUSAL}\n`);
      return;
    }
    next();
  };
}
