// Where a successful sign-in goes (A7, DR-11): read as legacy reads `next` (login.php:6 at cd6344d, PHP's $_REQUEST
// with the cookie first), and followed only when it stays inside the application (B-01 and B-02 fixed).
import { parseCookie } from "cookie";

/** What the form carries when no destination is given: the list. */
export const DEFAULT_DESTINATION = "/";

/** A value sent as a list (`next[]=…`): PHP reads it as an array, which becomes the text "Array" in a redirect. */
const LIST = Symbol("list");
type Read = string | typeof LIST | undefined;

function fromCookie(request: Request): Read {
  const header = request.headers.get("cookie");
  return header ? parseCookie(header).next : undefined;
}

function fromParams(params: URLSearchParams | FormData): Read {
  const value = params.get("next");
  if (typeof value === "string") return value;
  if ([...params.keys()].some((k) => k.startsWith("next["))) return LIST;
  return undefined;
}

/** The destination the sign-in form carries: from the cookie, else the address; a list carries nothing (S-01.01.11). */
export function destinationForForm(request: Request): string {
  const read = fromCookie(request) ?? fromParams(new URL(request.url).searchParams) ?? DEFAULT_DESTINATION;
  return read === LIST ? "" : read;
}

/** The destination of a submitted sign-in: from the cookie, else the form, else the address. */
export function destinationOfAttempt(request: Request, form: FormData): string {
  const read = fromCookie(request) ?? fromParams(form) ?? fromParams(new URL(request.url).searchParams) ?? DEFAULT_DESTINATION;
  return read === LIST ? "Array" : read;
}

/**
 * The destination to redirect to: as given when it is a path inside the application, the list otherwise. An empty
 * destination is kept (legacy redirects to the empty address).
 */
export function safeDestination(destination: string): string {
  if (destination === "") return "";
  // A browser drops spaces and control characters at either end of a Location ("  //host" becomes "//host"), so a
  // destination that has any there, or a control character anywhere, is not judged as written: it goes to the list.
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]|^[\u0000-\u0020]|[\u0000-\u0020]$/.test(destination)) return DEFAULT_DESTINATION;
  if (destination.startsWith("/")) return /^\/[/\\]/.test(destination) ? DEFAULT_DESTINATION : destination;
  if (destination.includes("\\")) return DEFAULT_DESTINATION;
  const beforeSlash = destination.split("/")[0]!;
  return beforeSlash.includes(":") ? DEFAULT_DESTINATION : destination;
}

/**
 * The sign-in address that brings a person back to the address they asked for (A1; legacy's require_login(),
 * includes/common.php:36-41 at cd6344d): the path and query of the request, form-encoded as the destination.
 */
export function signInAddressFor(requestUrl: string): string {
  const { pathname, search } = new URL(requestUrl);
  return `/sign-in?${new URLSearchParams({ next: pathname + search }).toString()}`;
}
