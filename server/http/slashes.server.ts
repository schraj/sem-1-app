// A path with repeated slashes is redirected (308) to the same path with single slashes, so the mailed link
// `<site address>//cancel?…` still opens its page. A rewrite would break hydration (spike S4). The redirect names a
// path only, never a host (A17).
import type { RequestHandler } from "express";

export function collapseSlashes(url: string): string {
  const q = url.indexOf("?");
  const path = q < 0 ? url : url.slice(0, q);
  return path.replace(/\/{2,}/g, "/") + (q < 0 ? "" : url.slice(q));
}

export function slashRedirect(): RequestHandler {
  return (req, res, next) => {
    const fixed = collapseSlashes(req.originalUrl);
    if (fixed !== req.originalUrl) return res.redirect(308, fixed);
    next();
  };
}
