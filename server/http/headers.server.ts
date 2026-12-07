// Security headers on every response (A18), with a nonce drawn afresh for each response for React Router's inline
// scripts. Pages are not stored; static files set their own caching.
import crypto from "node:crypto";
import type { RequestHandler } from "express";

export function securityHeaders(opts: { devServerConnect?: string } = {}): RequestHandler {
  return (_req, res, next) => {
    const nonce = crypto.randomBytes(16).toString("base64");
    res.locals.cspNonce = nonce;
    const connect = opts.devServerConnect ? `; connect-src 'self' ${opts.devServerConnect}` : "";
    res.setHeader(
      "Content-Security-Policy",
      `default-src 'self'; script-src 'self' 'nonce-${nonce}'; style-src 'self'; img-src 'self'; object-src 'none'; ` +
        `base-uri 'none'; frame-ancestors 'none'; form-action 'self'${connect}`,
    );
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "same-origin");
    res.setHeader("Cache-Control", "no-store, no-cache");
    next();
  };
}
