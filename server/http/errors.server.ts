// The failure answers, in one place for both layers: the Express middleware in front of React Router and the pages'
// root middleware (which also answers for a loader or action that the error hook in app/entry.server.tsx marked). They
// keep the security headers (A18): Express's own final handler would replace them.
//   - The database cannot be reached or stopped answering: only legacy's sentence, status 200 (A21, QR-05,
//     includes/common.php:10-13), built and logged by one function for both layers.
//   - An error raised before the pages with a client-error status (a malformed address): that status, not 500.
//   - A missing static file: a plain 404 that never reaches the session or the pages.
//   - Anything else before the pages: 500 and a whole page in the site's layout saying the request could not be
//     completed (A22), drawn by the page the caller gives (app/failurePage.tsx, from server/app.ts). Failures inside the
//     pages are React Router's, rendered by the root ErrorBoundary; both draw the page's own part with FailureContent.
import type { ErrorRequestHandler, RequestHandler } from "express";
import { config } from "../config/config.server";
import { passedQueryLimit } from "../db/pool.server";
import { loadSettings, SHIPPED_SETTINGS } from "../settings/settings.server";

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

/** The database answer, logged once: legacy's status (200), its content type and the body above. */
function databaseUnavailable(err: unknown): { status: number; contentType: string; body: string } {
  console.error(`database not available: ${errorText(err)}`);
  return { status: 200, contentType: "text/html; charset=utf-8", body: databaseUnavailableBody(err) };
}

/** The database answer for the pages (React Router's root middleware returns it instead of the page). */
export function databaseUnavailableResponse(err: unknown): Response {
  const answer = databaseUnavailable(err);
  return new Response(answer.body, { status: answer.status, headers: { "Content-Type": answer.contentType } });
}

// The network errors of a server that cannot be reached, and PostgreSQL's own refusals of a connection: class 08
// (connection exception), class 28 (authorization), a server shutting down or starting (57P01-57P03), and a database
// that does not exist (3D000). Any other error is a failure of the request, not of the database's availability.
const UNREACHABLE_NET = new Set(["ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN", "ETIMEDOUT", "EHOSTUNREACH", "ENETUNREACH", "ECONNRESET", "EPIPE"]);
const UNREACHABLE_SQLSTATE = /^(08|28)|^(57P01|57P02|57P03|3D000)$/;
// Messages node-postgres gives a connection that could not be opened in time or that was lost.
const UNREACHABLE_MESSAGE = /timeout exceeded when trying to connect|Connection terminated/;

/**
 * Whether this error means PostgreSQL could not be reached, would not take a connection, or stopped answering (a query
 * past QUERY_LIMIT_MS) (A21).
 */
export function isDatabaseUnreachable(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const code = (err as { code?: unknown }).code;
  if (typeof code === "string" && (UNREACHABLE_NET.has(code) || UNREACHABLE_SQLSTATE.test(code))) return true;
  if (UNREACHABLE_MESSAGE.test(err.message) || passedQueryLimit(err)) return true;
  // Connecting to a name with several addresses fails with one error per address.
  return err instanceof AggregateError && err.errors.some(isDatabaseUnreachable);
}

/** The status of an error that is the client's (Express and its router mark them, a bad percent-encoding is 400). */
function clientErrorStatus(err: unknown): number | undefined {
  const status = (err as { status?: unknown; statusCode?: unknown } | null)?.status ?? (err as { statusCode?: unknown } | null)?.statusCode;
  return typeof status === "number" && status >= 400 && status < 500 ? status : undefined;
}

/** Draws the failure page with the site's name and contact. */
export type FailurePage = (site: { siteName: string; contactEmail: string }) => string;

/** The settings' name and contact when they can still be read, the shipped values otherwise. */
async function siteForFailurePage(): Promise<{ siteName: string; contactEmail: string }> {
  try {
    const s = await loadSettings();
    return { siteName: s.siteName, contactEmail: s.contactEmail };
  } catch {
    return { siteName: SHIPPED_SETTINGS.site_name!, contactEmail: SHIPPED_SETTINGS.contact_email! };
  }
}

export function assetNotFound(): RequestHandler {
  return (_req, res) => {
    res.status(404).type("text/plain").send("Not found");
  };
}

export function errorHandler(failurePage: FailurePage): ErrorRequestHandler {
  return async (err: unknown, _req, res, next) => {
    if (res.headersSent) return next(err);
    if (isDatabaseUnreachable(err)) {
      const answer = databaseUnavailable(err);
      res.status(answer.status).type(answer.contentType).send(answer.body);
      return;
    }
    const clientStatus = clientErrorStatus(err);
    if (clientStatus) {
      res.status(clientStatus).type("text/plain").send(clientStatus === 404 ? "Not found" : "Bad request");
      return;
    }
    console.error(`request failed before the pages: ${err instanceof Error ? err.stack : String(err)}`);
    const page = failurePage(await siteForFailurePage());
    if (res.headersSent) return next(err);
    res.status(500).type("text/html; charset=utf-8").send(page);
  };
}
