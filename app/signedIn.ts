// The booking pages' gate (A1): a route lists it first, so a request that may not be answered is redirected before
// any loader or action reads anything. The rule is the domain's (bookingRedirect); this only reads the request.
import { redirect, type MiddlewareFunction } from "react-router";
import { bookingRedirect } from "../server/auth/access.server";
import { sessionContext } from "./context";
import { pageAddress } from "./requestValues";

/** The gate of the booking page (any method) or of the submission address (submissions only). */
export function bookingGate({ submissionsOnly }: { submissionsOnly: boolean }): MiddlewareFunction<Response> {
  return ({ request, context }, next) => {
    const to = bookingRedirect({
      signedIn: context.get(sessionContext).current() !== null,
      address: pageAddress(request),
      method: request.method,
      submissionsOnly,
    });
    if (to !== null) throw redirect(to);
    return next();
  };
}
