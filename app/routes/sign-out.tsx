import { redirect } from "react-router";
import { signOut } from "../../server/auth/signOut.server";
import { sessionContext } from "../context";
import type { Route } from "./+types/sign-out";

/** A plain link, as legacy's: it needs no session and no confirmation, and goes to the list (S-01.02.01, A17). */
export async function loader({ context }: Route.LoaderArgs) {
  await signOut(context.get(sessionContext));
  return redirect("/");
}
