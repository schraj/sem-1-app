import { data } from "react-router";

// Every address that is no page. Matching it, rather than nothing, lets the root loader run, so the not-found page
// (the root ErrorBoundary) is a whole page in the site's layout with the site name and contact (A25, S-04.03.10).
export function loader(): never {
  throw data(null, { status: 404 });
}

// A page module, not a resource route; the loader always throws, so the root ErrorBoundary renders instead.
export default function NotFound() {
  return null;
}
