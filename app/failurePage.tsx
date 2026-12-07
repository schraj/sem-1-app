import { renderToStaticMarkup } from "react-dom/server";
import { FailureContent } from "./failure";
import { Frame } from "./frame";
import { HEAD_LINKS, HeadMeta } from "./head";

/**
 * The whole page for a request that failed before the pages (A22): the site's layout, its one stylesheet and icon, and
 * the failure page's own part drawn as the pages draw it (FailureContent). It needs no router, session or database: the caller gives the site name and
 * contact (the settings when they can still be read, the shipped values otherwise), and who is signed in is not shown,
 * since the session may be what failed. No script: nothing on it needs one.
 */
export function renderFailurePage(site: { siteName: string; contactEmail: string }): string {
  return (
    "<!DOCTYPE html>" +
    renderToStaticMarkup(
      <html lang="en">
        <head>
          <HeadMeta />
          {HEAD_LINKS.map((link) => (
            <link key={link.rel} {...link} />
          ))}
        </head>
        <body>
          <Frame siteName={site.siteName} contactEmail={site.contactEmail} signedInAs={undefined}>
            <FailureContent siteName={site.siteName} />
          </Frame>
        </body>
      </html>,
    )
  );
}
