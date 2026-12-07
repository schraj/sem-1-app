export function loader(): never {
  throw new Response("Database not available. Please try again later.", { status: 503 });
}
export default function T() { return <p>should not render</p>; }
