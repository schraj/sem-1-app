import { Form } from "react-router";
import { confirmCancel, openCancel, type CancelPage } from "../../server/cancel/cancel.server";
import { pageTitle } from "../title";
import type { Route } from "./+types/cancel";

// The cancel page (cancel.php at cd6344d): no sign-in (A1); the booking is named only by the token of its link (A11).

export const meta: Route.MetaFunction = ({ matches }) => pageTitle("Cancel", matches);

/** Opening the link: the token is read from the address. */
export async function loader({ request }: Route.LoaderArgs) {
  return openCancel(new URL(request.url).searchParams.get("token") ?? "");
}

/** Confirming: the token is read from the submitted form only; the response is the result page itself (A25). */
export async function action({ request }: Route.ActionArgs) {
  const token = (await request.formData()).get("token");
  return confirmCancel(typeof token === "string" ? token : "");
}

function CancelState({ page }: { page: CancelPage }) {
  switch (page.kind) {
    case "cancelled":
      return <p>Your place at {page.title} has been cancelled. Thank you for letting us know.</p>;
    case "notFound":
      return <p>This booking could not be found, or it has already been cancelled.</p>;
    case "question":
      return (
        <>
          <p>
            Cancel the place for <b>{page.name}</b> at <b>{page.title}</b> on {page.date} at {page.time}?
          </p>
          <Form method="post" action="/cancel" reloadDocument>
            <input type="hidden" name="token" value={page.token} />
            <input type="submit" value="Yes, cancel my place" />
          </Form>
        </>
      );
  }
}

export default function Cancel({ loaderData, actionData }: Route.ComponentProps) {
  return (
    <>
      <h1>Cancel a place</h1>
      <CancelState page={actionData ?? loaderData} />
      <p>
        <a href="/">Back to the list</a>
      </p>
    </>
  );
}
