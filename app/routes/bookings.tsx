import { redirect } from "react-router";
import { book } from "../../server/booking/booking.server";
import { BookingPage } from "../bookingPage";
import { sessionContext, settingsContext } from "../context";
import { requireSignIn } from "../signedIn";
import { pageTitle } from "../title";
import type { Route } from "./+types/bookings";

export const meta: Route.MetaFunction = ({ matches }) => pageTitle("Sign up", matches);

/**
 * Only a submission is answered here. Asking for the address (signing in after a submission whose session had ended,
 * or reloading a result once the page has hydrated) leads to the list (S-01.03.03, docs/system-design.md section 14).
 */
export const middleware: Route.MiddlewareFunction[] = [
  requireSignIn,
  ({ request }, next) => {
    if (request.method === "GET" || request.method === "HEAD") throw redirect("/");
    return next();
  },
];

/** A booking submission: the response is the result page itself, not a redirect (A25). */
export async function action({ request, context }: Route.ActionArgs) {
  const form = await request.formData();
  const result = await book({
    number: String(form.get("seminar") ?? ""),
    dietary: String(form.get("dietary") ?? ""),
    accountId: context.get(sessionContext).current()!.accountId,
    settings: context.get(settingsContext),
  });
  switch (result.kind) {
    case "unknown":
      throw redirect("/");
    case "refused":
      return { kind: "open" as const, seminar: result.seminar, name: result.name, closeHour: result.closeHour, message: result.message };
    default:
      return result;
  }
}

export default function Bookings({ actionData }: Route.ComponentProps) {
  return actionData ? <BookingPage view={actionData} /> : null;
}
