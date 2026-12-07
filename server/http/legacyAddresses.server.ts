// Bookmarks of legacy's three pages keep working (DR-15, A38): a GET or HEAD of `/index.php`, `/login.php` or
// `/signup.php` answers a permanent redirect to the new address. Nothing else of legacy's is answered: its other files
// and its old cancel links stay "not found", and a form sent to an old address is not redirected. Each Location is a
// path on this site built from the table below and the request's query only, never from a request header (A17).
import type { RequestHandler } from "express";

/** The new address for a legacy page address, or undefined when the path is not one of the three. */
export function legacyPageLocation(path: string, query: string): string | undefined {
  switch (path) {
    case "/index.php":
      return "/";
    case "/login.php":
      // Carried as it is: the sign-in page reads `next` from it and checks it before following it (A7).
      return query === "" ? "/sign-in" : `/sign-in?${query}`;
    case "/signup.php": {
      // The last `id`, as PHP reads a repeated parameter, handed to the booking page as one path segment; the booking
      // page's own reading of the number decides, and an unreadable one ends at the list as an unknown seminar does.
      const id = new URLSearchParams(query).getAll("id").at(-1) ?? "";
      return id === "" ? "/seminars" : `/seminars/${encodeURIComponent(id)}`;
    }
    default:
      return undefined;
  }
}

export function legacyPageRedirects(): RequestHandler {
  return (req, res, next) => {
    if (req.method !== "GET" && req.method !== "HEAD") return next();
    const q = req.originalUrl.indexOf("?");
    const location = legacyPageLocation(req.path, q < 0 ? "" : req.originalUrl.slice(q + 1));
    if (location === undefined) return next();
    res.redirect(301, location);
  };
}
