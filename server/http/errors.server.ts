// Answers for the Express layer in front of React Router, so they keep the security headers (A18): Express's own
// final handler replaces them. A missing static file is a plain 404; an error raised before React Router (the session
// store failing, for example) is a plain 500. Pages and their errors are React Router's.
import type { ErrorRequestHandler, RequestHandler } from "express";

export function assetNotFound(): RequestHandler {
  return (_req, res) => {
    res.status(404).type("text/plain").send("Not found");
  };
}

export function errorHandler(): ErrorRequestHandler {
  return (err: unknown, _req, res, next) => {
    console.error(`request failed before the pages: ${err instanceof Error ? err.stack : String(err)}`);
    if (res.headersSent) return next(err);
    res.status(500).type("text/plain").send("Sorry, the request could not be completed.");
  };
}
