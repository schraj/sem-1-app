import { dbContext } from "../context";
import { Form } from "react-router";
import { book, getSeminar } from "../domain/booking";
import type { Route } from "./+types/book";

export const meta: Route.MetaFunction = ({ loaderData }) => [{ title: `Book ${loaderData?.seminar.title ?? ""} - Seminars` }];

export async function loader({ params, context }: Route.LoaderArgs) {
  const seminar = await getSeminar(context.get(dbContext), Number(params.id));
  if (!seminar) throw new Response("No such seminar", { status: 404 });
  return { seminar };
}

export async function action({ params, request, context }: Route.ActionArgs) {
  const fd = await request.formData();
  return book(context.get(dbContext), Number(params.id), String(fd.get("name") ?? ""));
}

export default function Book({ loaderData, actionData }: Route.ComponentProps) {
  if (actionData?.ok) return <><h1>Booked</h1><p id="ref">Reference {actionData.ref}</p></>;
  return (
    <>
      <h1>{loaderData.seminar.title}</h1>
      {actionData && !actionData.ok ? <p id="error">{actionData.error}</p> : null}
      <Form method="post" reloadDocument id="book-form">
        <label>Name <input name="name" /></label>
        <button type="submit">Book</button>
      </Form>
    </>
  );
}
