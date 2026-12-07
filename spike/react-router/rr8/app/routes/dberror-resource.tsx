// Resource route (no default export): the loader's Response is sent as is.
export function loader() {
  return new Response("Database not available. Please try again later.", { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } });
}
