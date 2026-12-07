import { sessionContext } from "../context";
import { Form } from "react-router";
import type { Route } from "./+types/login";

export const meta: Route.MetaFunction = () => [{ title: "Sign in - Seminars" }];

let postCount = 0; // spike-only: counts action runs to prove reload re-sends the POST

export function loader({ context }: Route.LoaderArgs) {
  context.get(sessionContext).noteVisit();
  return { userId: context.get(sessionContext).userId() ?? null, sid: context.get(sessionContext).id() ?? null };
}

export async function action({ request, context }: Route.ActionArgs) {
  const fd = await request.formData();
  const email = String(fd.get("email") ?? "");
  const password = String(fd.get("password") ?? "");
  postCount++;
  if (password !== "bergen22") return { ok: false as const, email, error: "Wrong email or password.", postCount };
  const before = context.get(sessionContext).id() ?? null;
  await context.get(sessionContext).signIn(1);
  return { ok: true as const, email, before, after: context.get(sessionContext).id() ?? null, postCount };
}

export default function Login({ actionData, loaderData }: Route.ComponentProps) {
  if (actionData?.ok) {
    // The result page is rendered by the POST itself; no redirect.
    return (
      <>
        <h1>Welcome</h1>
        <p id="result">Signed in as {actionData.email}</p>
        <p id="sids" data-before={actionData.before ?? ""} data-after={actionData.after ?? ""}>session regenerated</p>
        <p id="count">{actionData.postCount}</p>
        <form method="post" action="/logout"><button id="logout">Sign out</button></form>
      </>
    );
  }
  return (
    <>
      <h1>Sign in</h1>
      <p id="state">{loaderData.userId ? `already user ${loaderData.userId}` : "anonymous"}</p>
      {actionData?.error ? <p id="error">{actionData.error}</p> : null}
      <Form method="post" reloadDocument id="login-form">
        <label>Email <input name="email" type="email" defaultValue={actionData?.email} /></label>
        <label>Password <input name="password" type="password" /></label>
        <button type="submit">Sign in</button>
      </Form>
    </>
  );
}
