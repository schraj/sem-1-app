// The failure answers, in one place for both layers: the Express middleware in front of React Router and the pages'
// root middleware. They keep the security headers (A18): Express's own final handler would replace them.
//   - The database cannot be reached: only legacy's sentence, status 200 (A21, QR-05, includes/common.php:10-13).
//   - An error raised before the pages with a client-error status (a malformed address): that status, not 500.
//   - A missing static file: a plain 404 that never reaches the session or the pages.
//   - Anything else before the pages: 500 and a whole page saying the request could not be completed (A22). Failures
//     inside the pages are React Router's, rendered by the root ErrorBoundary with the same words.
import type { ErrorRequestHandler, RequestHandler } from "express";
import { REQUEST_FAILED } from "../../app/failure";
import { config } from "../config/config.server";
import { isDatabaseUnreachable } from "../db/pool.server";

export const DATABASE_UNAVAILABLE = "Database not available. Please try again later.";

const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function errorText(err: unknown): string {
  if (!(err instanceof Error)) return String(err);
  return err.message || String((err as { code?: unknown }).code ?? err.name);
}

/** Legacy's answer when the database cannot be opened: the error text first when debugging, then the sentence. */
export function databaseUnavailableBody(err: unknown, debug = config().debug): string {
  return (debug ? escapeHtml(errorText(err)) : "") + DATABASE_UNAVAILABLE;
}

/** The same answer for the pages (React Router's root middleware returns it instead of the page). */
export function databaseUnavailableResponse(err: unknown): Response {
  console.error(`database not available: ${errorText(err)}`);
  return new Response(databaseUnavailableBody(err), { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } });
}

export { isDatabaseUnreachable };

/** The status of an error that is the client's (Express and its router mark them, a bad percent-encoding is 400). */
function clientErrorStatus(err: unknown): number | undefined {
  const status = (err as { status?: unknown; statusCode?: unknown } | null)?.status ?? (err as { statusCode?: unknown } | null)?.statusCode;
  return typeof status === "number" && status >= 400 && status < 500 ? status : undefined;
}

/** A whole page for a failure before the pages: React's layout and the settings may be what failed, so it is plain. */
const failurePage = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Error</title></head><body><main><h1>Error</h1><p>${REQUEST_FAILED}</p></main></body></html>`;

export function assetNotFound(): RequestHandler {
  return (_req, res) => {
    res.status(404).type("text/plain").send("Not found");
  };
}

export function errorHandler(): ErrorRequestHandler {
  return (err: unknown, _req, res, next) => {
    if (res.headersSent) return next(err);
    if (isDatabaseUnreachable(err)) {
      console.error(`database not available: ${errorText(err)}`);
      res.status(200).type("text/html; charset=utf-8").send(databaseUnavailableBody(err));
      return;
    }
    const clientStatus = clientErrorStatus(err);
    if (clientStatus) {
      res.status(clientStatus).type("text/plain").send(clientStatus === 404 ? "Not found" : "Bad request");
      return;
    }
    console.error(`request failed before the pages: ${err instanceof Error ? err.stack : String(err)}`);
    res.status(500).type("text/html; charset=utf-8").send(failurePage);
  };
}
