import { renderToStaticMarkup } from "react-dom/server";
import pico from "@picocss/pico/css/pico.classless.min.css?url";
import { FailureContent } from "./failure";
import { Frame } from "./frame";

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
          <meta charSet="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <link rel="stylesheet" href={pico} />
          <link rel="icon" href="/favicon.ico" type="image/x-icon" />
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
