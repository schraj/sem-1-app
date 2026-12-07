import { redirect } from "react-router";
import { openBookingPage } from "../../server/booking/booking.server";
import { BookingPage } from "../bookingPage";
import { sessionContext, settingsContext } from "../context";
import { bookingGate } from "../signedIn";
import { pageTitle } from "../title";
import type { Route } from "./+types/seminar";

export const meta: Route.MetaFunction = ({ matches }) => pageTitle("Sign up", matches);

export const middleware: Route.MiddlewareFunction[] = [bookingGate({ submissionsOnly: false })];

/** The booking page of a seminar; an address that names no seminar goes to the list (S-03.01.02). */
export async function loader({ params, context }: Route.LoaderArgs) {
  const page = await openBookingPage({
    number: params.number,
    accountId: context.get(sessionContext).current()!.accountId,
    settings: context.get(settingsContext),
  });
  if (page.kind === "unknown") throw redirect("/");
  return page;
}

export default function Seminar({ loaderData }: Route.ComponentProps) {
  return <BookingPage view={loaderData} />;
}
