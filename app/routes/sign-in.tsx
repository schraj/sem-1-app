import { data, Form, redirect, useRouteLoaderData } from "react-router";
import { destinationForForm, destinationOfAttempt, safeDestination } from "../../server/auth/destination.server";
import { signIn } from "../../server/auth/signIn.server";
import { clientAddressContext, redirectLocationContext, sessionContext } from "../context";
import { nextCookie } from "../requestValues";
import type { RootData } from "../root";
import { pageTitle } from "../title";
import type { Route } from "./+types/sign-in";

const FAILED = "Sorry, that email address and password do not match our records.";

export const meta: Route.MetaFunction = ({ matches }) => pageTitle("Sign in", matches);

/** The form, carrying the destination; opening it changes nothing (S-01.01.10). */
export function loader({ request }: Route.LoaderArgs) {
  return { next: destinationForForm({ nextCookie: nextCookie(request), query: new URL(request.url).searchParams }), email: "", failed: false };
}

/** One attempt: on success a new session and the destination; on failure the form again with the one message. */
export async function action({ request, context }: Route.ActionArgs) {
  const form = await request.formData();
  const next = destinationOfAttempt({ nextCookie: nextCookie(request), query: new URL(request.url).searchParams, form });
  const result = await signIn({
    email: String(form.get("email") ?? ""),
    password: String(form.get("password") ?? ""),
    clientAddress: context.get(clientAddressContext),
  });
  if (!result.ok) return data({ next, email: result.email, failed: true }, { status: 200 });
  await context.get(sessionContext).signIn({ accountId: result.accountId, name: result.name });
  // The destination is sent exactly as checked, also when it is empty or relative (A7).
  const destination = safeDestination(next);
  context.get(redirectLocationContext).keep(destination);
  return redirect(destination === "" ? "/" : destination);
}

export default function SignIn({ loaderData, actionData }: Route.ComponentProps) {
  const contactEmail = useRouteLoaderData<RootData>("root")?.contactEmail ?? "";
  const { next, email, failed } = actionData ?? loaderData;
  return (
    <>
      <h1>Sign in</h1>
      {failed && <p>{FAILED}</p>}
      <Form method="post" action={`/sign-in?next=${encodeURIComponent(next)}`} reloadDocument>
        <input type="hidden" name="next" value={next} />
        <p>
          <label>
            Email address
            <input type="text" name="email" size={40} defaultValue={email} />
          </label>
        </p>
        <p>
          <label>
            Password
            <input type="password" name="password" size={40} />
          </label>
        </p>
        <p>
          <input type="submit" value="Sign in" />
        </p>
      </Form>
      <p>
        <small>Forgotten your password? Please email {contactEmail}.</small>
      </p>
    </>
  );
}
