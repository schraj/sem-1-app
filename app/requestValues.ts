// What pages read from a request, read one way (A36): the address asked for and the `next` cookie.
import { parseCookie } from "cookie";

/**
 * The address a request asked for: its path and query as sent. A page's data request is read as React Router reads it
 * (react-router 8.5.3, lib/server-runtime/urls.ts getNormalizedPath), as the page's own address (A1):
 * `/seminars/1.data` is `/seminars/1`, `/seminars/1/_.data` is `/seminars/1/`, `/_.data` is `/`, and its `_routes`
 * parameter is dropped.
 */
export function pageAddress(request: Request): string {
  const { pathname, search } = new URL(request.url);
  if (!pathname.endsWith(".data")) return pathname + search;
  const path = pathname.endsWith("/_.data") ? pathname.slice(0, -"_.data".length) : pathname.slice(0, -".data".length);
  const query = new URLSearchParams(search);
  query.delete("_routes");
  const kept = query.toString();
  return kept ? `${path}?${kept}` : path;
}

/** The value of the cookie named `next`, which legacy reads before the form and the address (A7). */
export function nextCookie(request: Request): string | undefined {
  const header = request.headers.get("cookie");
  return header ? parseCookie(header).next : undefined;
}
