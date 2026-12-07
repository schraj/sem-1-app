import { isRouteErrorResponse, Links, Meta, Outlet, Scripts, ScrollRestoration, useRouteLoaderData } from "react-router";
import type { LinksFunction } from "react-router";
import { databaseUnavailableResponse, isDatabaseUnreachable } from "../server/http/errors.server";
import { FailureContent } from "./failure";
import { Frame } from "./frame";
import { HEAD_LINKS, HeadMeta } from "./head";
import { titleText } from "./title";
import { loadSettings } from "../server/settings/settings.server";
import { databaseFailureContext, sessionContext, settingsContext } from "./context";
import { useNonce } from "./nonce";
import type { Route } from "./+types/root";

export const links: LinksFunction = () => HEAD_LINKS;

/**
 * The settings are read once per request, before any loader or action, so a change made by SQL shows on the next page
 * (A27). When the database cannot be reached, at that read or at any later query of the request's loaders and actions
 * (the error hook in entry.server.tsx marks the request), the answer is only legacy's sentence (A21), never the page,
 * for pages and their data requests alike.
 */
export const middleware: Route.MiddlewareFunction[] = [
  async ({ context }, next) => {
    try {
      context.set(settingsContext, await loadSettings());
    } catch (err) {
      if (isDatabaseUnreachable(err)) return databaseUnavailableResponse(err);
      throw err;
    }
    const response = await next();
    const failure = context.get(databaseFailureContext);
    return failure ? databaseUnavailableResponse(failure.error) : response;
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
        <HeadMeta />
        <Meta />
        <Links nonce={nonce} />
      </head>
      <body>
        <Frame siteName={data?.siteName ?? ""} contactEmail={data?.contactEmail ?? ""} signedInAs={data?.signedInAs ?? null}>
          {children}
        </Frame>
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
        <title>{titleText("Not found", siteName)}</title>
        <h1>Not found</h1>
        <p>The page you asked for does not exist.</p>
      </>
    );
  }
  return <FailureContent siteName={siteName} />;
}
