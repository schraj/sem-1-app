// Loader (GET) and action (POST) throw DatabaseUnavailableError; entry.server turns that into bare text.
import { DatabaseUnavailableError } from "../domain/errors";
export function loader({ request }: { request: Request }) {
  if (new URL(request.url).searchParams.get("ok") === "1") return null;
  throw new DatabaseUnavailableError();
}
export function action(): never { throw new DatabaseUnavailableError(); }
export default function DbDown() {
  return <form method="post" action="/dbdown?ok=1" id="dbdown-form"><button>Post</button></form>;
}
