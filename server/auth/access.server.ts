// Who may ask for booking (A1; legacy's require_login(), includes/common.php:36-41 at cd6344d): the booking page and
// the booking submission need a signed-in session; nothing else does.
import { signInAddressFor } from "./destination.server";

/**
 * Where a request for the booking page or the booking submission goes instead of being answered, or null to answer
 * it. Without a session: sign-in, back to the address asked for (A1). The submission address answers submissions
 * only; asking for it leads to the list (S-01.03.03).
 */
export function bookingRedirect(request: { signedIn: boolean; address: string; method: string; submissionsOnly: boolean }): string | null {
  if (!request.signedIn) return signInAddressFor(request.address);
  if (request.submissionsOnly && (request.method === "GET" || request.method === "HEAD")) return "/";
  return null;
}
