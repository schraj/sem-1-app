import type { Route } from "./+types/boom";

export function loader({ request }: Route.LoaderArgs) {
  if (new URL(request.url).searchParams.get("where") === "loader") throw new Error("loader exploded SECRET_DETAIL");
  return null;
}
export function action(): never { throw new Error("action exploded SECRET_DETAIL"); }

export default function Boom() {
  return <form method="post" id="boom-form"><button>Explode</button></form>;
}
