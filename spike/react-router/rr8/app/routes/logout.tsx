import { sessionContext } from "../context";
import type { Route } from "./+types/logout";

export const meta: Route.MetaFunction = () => [{ title: "Signed out - Seminars" }];

export async function action({ context }: Route.ActionArgs) {
  await context.get(sessionContext).signOut();
  return { signedOut: true };
}

export function loader() { return null; }

export default function Logout({ actionData }: Route.ComponentProps) {
  return <h1 id="out">{actionData?.signedOut ? "You are signed out" : "Sign out"}</h1>;
}
