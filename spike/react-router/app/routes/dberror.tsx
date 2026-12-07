// UI route (has a default export) whose loader returns a bare Response.
export function loader() {
  return new Response("Database not available. Please try again later.", { status: 200, headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
export default function DbError() { return <p>should not render</p>; }
