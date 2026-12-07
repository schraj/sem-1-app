import { redirect } from "react-router";
import { bookingGate } from "../signedIn";
import type { Route } from "./+types/seminars";

export const middleware: Route.MiddlewareFunction[] = [bookingGate({ submissionsOnly: false })];

/** A booking address without a seminar number names no seminar: the list (S-03.01.02). */
export function loader() {
  return redirect("/");
}
