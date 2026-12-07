// What pages read from a request, read one way (A36): the address asked for and the `next` cookie.
import { parseCookie } from "cookie";

/**
 * The address a request asked for: its path and query as sent. A page's data request (`/seminars/1.data`,
 * `/_root.data`, with React Router's `_routes` parameter) is read as the page's own address (A1).
 */
export function pageAddress(request: Request): string {
  const { pathname, search } = new URL(request.url);
  if (!pathname.endsWith(".data")) return pathname + search;
  const path = pathname === "/_root.data" ? "/" : pathname.slice(0, -".data".length);
  const kept = search.slice(1).split("&").filter((part) => part !== "" && decodeURIComponent(part.split("=")[0]!.replace(/\+/g, " ")) !== "_routes");
  return kept.length ? `${path}?${kept.join("&")}` : path;
}

/** The value of the cookie named `next`, which legacy reads before the form and the address (A7). */
export function nextCookie(request: Request): string | undefined {
  const header = request.headers.get("cookie");
  return header ? parseCookie(header).next : undefined;
}
