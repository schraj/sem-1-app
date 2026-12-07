import { sessionContext, dbContext } from "../context";
import { Form, Link } from "react-router";
import { listSeminars } from "../domain/booking";
import type { Route } from "./+types/home";

export const meta: Route.MetaFunction = () => [{ title: "Seminars" }];

export async function loader({ context }: Route.LoaderArgs) {
  return { seminars: await listSeminars(context.get(dbContext)), userId: context.get(sessionContext).userId() ?? null };
}

// The index route's action. Reached only with ?index in the URL.
export async function action({ request }: Route.ActionArgs) {
  const fd = await request.formData();
  return { echoed: String(fd.get("q") ?? "") };
}

export default function Home({ loaderData, actionData }: Route.ComponentProps) {
  return (
    <>
      <h1>Seminars</h1>
      <p id="who">{loaderData.userId ? `Signed in as user ${loaderData.userId}` : "Not signed in"}</p>
      <ul>
        {loaderData.seminars.map((s) => (
          <li key={s.id}>
            <Link reloadDocument to={`/book/${s.id}`} id={`link-rd-${s.id}`}>{s.title} (Link reloadDocument)</Link>
            {" | "}
            <a href={`/book/${s.id}`} id={`a-${s.id}`}>plain a</a>
            {" | "}
            <Link to={`/book/${s.id}`} id={`link-spa-${s.id}`}>Link without reloadDocument</Link>
          </li>
        ))}
      </ul>
      {actionData ? <p id="echo">Echo: {actionData.echoed}</p> : null}
      <h2>Index-route forms</h2>
      <Form method="post" reloadDocument id="rr-form"><input name="q" defaultValue="rr" /><button>RR Form</button></Form>
      <form method="post" id="plain-form"><input name="q" defaultValue="plain" /><button>plain form</button></form>
    </>
  );
}
