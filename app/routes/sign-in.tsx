import { Form, useRouteLoaderData } from "react-router";
import type { RootData } from "../root";
import { pageTitle } from "../title";
import type { Route } from "./+types/sign-in";

export const meta: Route.MetaFunction = ({ matches }) => pageTitle("Sign in", matches);

export function loader({ request }: Route.LoaderArgs) {
  const url = new URL(request.url);
  return { next: url.searchParams.get("next") ?? "/" };
}

export default function SignIn({ loaderData }: Route.ComponentProps) {
  const contactEmail = useRouteLoaderData<RootData>("root")?.contactEmail ?? "";
  const { next } = loaderData;
  return (
    <>
      <h1>Sign in</h1>
      <Form method="post" action={`/sign-in?next=${encodeURIComponent(next)}`} reloadDocument>
        <input type="hidden" name="next" value={next} />
        <p>
          <label>
            Email address
            <input type="text" name="email" size={40} defaultValue="" />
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
