/**
 * The site's layout around a page's own part: the header with the site name and who is signed in, the main part and
 * the footer with the contact line. Used by every page (root.tsx) and by the failure page the server answers with
 * when a request fails before the pages (failurePage.tsx), so both look the same (A22).
 */
export function Frame(props: {
  siteName: string;
  contactEmail: string;
  /** The signed-in person's name, null when nobody is signed in, undefined when it is not known (a failure page). */
  signedInAs: string | null | undefined;
  children: React.ReactNode;
}) {
  return (
    <>
      <header>
        <nav>
          <ul>
            <li>
              <a href="/">{props.siteName}</a>
            </li>
          </ul>
          <ul>
            {props.signedInAs === undefined ? null : props.signedInAs !== null ? (
              <li>
                Signed in as {props.signedInAs} | <a href="/sign-out">Sign out</a>
              </li>
            ) : (
              <li>
                <a href="/sign-in">Sign in</a>
              </li>
            )}
          </ul>
        </nav>
      </header>
      <main>{props.children}</main>
      <footer>
        <small>Questions about a seminar? Contact {props.contactEmail}</small>
      </footer>
    </>
  );
}
