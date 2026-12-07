// A1: the booking page and the booking submission need a signed-in session; nothing else does. A route lists this
// middleware first, so a person who is not signed in is sent to sign in before any loader or action reads anything.
import { redirect, type MiddlewareFunction } from "react-router";
import { signInAddressFor } from "../server/auth/destination.server";
import { sessionContext } from "./context";

export const requireSignIn: MiddlewareFunction<Response> = ({ request, context }, next) => {
  if (context.get(sessionContext).current() === null) throw redirect(signInAddressFor(request.url));
  return next();
};
