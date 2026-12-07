import { titleText } from "./title";

/** What every failure page says, from the browser's ErrorBoundary and from the server's answers alike (A22). */
export const REQUEST_FAILED = "Sorry, the request could not be completed.";

/**
 * The failure page's own part: its title, heading and sentence (A22). The one drawing of it, used by the pages' error
 * boundary (root.tsx) and by the page the server answers with when a request fails before the pages (failurePage.tsx).
 */
export function FailureContent({ siteName }: { siteName: string }) {
  return (
    <>
      <title>{titleText("Error", siteName)}</title>
      <h1>Error</h1>
      <p>{REQUEST_FAILED}</p>
    </>
  );
}
