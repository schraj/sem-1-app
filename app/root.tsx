import { isRouteErrorResponse, Links, Meta, Outlet, Scripts, ScrollRestoration, useRouteLoaderData } from "react-router";
import type { LinksFunction } from "react-router";
import pico from "@picocss/pico/css/pico.classless.min.css?url";
import { databaseUnavailableResponse, isDatabaseUnreachable } from "../server/http/errors.server";
import { REQUEST_FAILED } from "./failure";
import { loadSettings } from "../server/settings/settings.server";
import { sessionContext, settingsContext } from "./context";
import { useNonce } from "./nonce";
import type { Route } from "./+types/root";

// The one stylesheet and the one site icon (A30), both from this origin; the icon is also the browser's default address.
export const links: LinksFunction = () => [
  { rel: "stylesheet", href: pico },
  { rel: "icon", href: "/favicon.ico", type: "image/x-icon" },
];

/**
 * The settings are read once per request, before any loader or action, so a change made by SQL shows on the next page
 * (A27). It is every page's first database read: when the database cannot be reached, the answer is only legacy's
 * sentence (A21), never the page.
 */
export const middleware: Route.MiddlewareFunction[] = [
  async ({ context }, next) => {
    try {
      context.set(settingsContext, await loadSettings());
    } catch (err) {
      if (isDatabaseUnreachable(err)) return databaseUnavailableResponse(err);
      throw err;
    }
    return next();
  },
];

/** What every page's frame shows: the site's name and contact, and who is signed in. */
export async function loader({ context }: Route.LoaderArgs) {
  const settings = context.get(settingsContext);
  const who = context.get(sessionContext).current();
  return { siteName: settings.siteName, contactEmail: settings.contactEmail, signedInAs: who?.name ?? null };
}

export type RootData = Awaited<ReturnType<typeof loader>>;

export function Layout({ children }: { children: React.ReactNode }) {
  const nonce = useNonce();
  const data = useRouteLoaderData<RootData>("root");
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <Meta />
        <Links nonce={nonce} />
      </head>
      <body>
        <header>
          <nav>
            <ul>
              <li>
                <a href="/">{data?.siteName}</a>
              </li>
            </ul>
            <ul>
              {data?.signedInAs != null ? (
                <li>
                  Signed in as {data.signedInAs} | <a href="/sign-out">Sign out</a>
                </li>
              ) : (
                <li>
                  <a href="/sign-in">Sign in</a>
                </li>
              )}
            </ul>
          </nav>
        </header>
        <main>{children}</main>
        <footer>
          <small>Questions about a seminar? Contact {data?.contactEmail}</small>
        </footer>
        <ScrollRestoration nonce={nonce} />
        <Scripts nonce={nonce} />
      </body>
    </html>
  );
}

export default function App() {
  return <Outlet />;
}

/** An address that is no page, or any failure inside the pages: a whole page in the site's layout (A22, A25). */
export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const siteName = useRouteLoaderData<RootData>("root")?.siteName ?? "";
  if (isRouteErrorResponse(error) && error.status === 404) {
    return (
      <>
        <title>{`Not found - ${siteName}`}</title>
        <h1>Not found</h1>
        <p>The page you asked for does not exist.</p>
      </>
    );
  }
  return (
    <>
      <title>{`Error - ${siteName}`}</title>
      <h1>Error</h1>
      <p>{REQUEST_FAILED}</p>
    </>
  );
}
