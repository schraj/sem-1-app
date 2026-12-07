import { useEffect } from "react";
import { isRouteErrorResponse, Links, Meta, Scripts, ScrollRestoration, type LinksFunction } from "react-router";
import { Outlet } from "react-router";
import pico from "@picocss/pico/css/pico.classless.min.css?url";
import { useRenderContext } from "./nonce";
import { dbDownContext } from "./context";
import type { Route } from "./+types/root";

export const links: LinksFunction = () => [{ rel: "stylesheet", href: pico }];

// Cross-site refusal for submissions (server-only export; stripped from the client bundle).
// APP_ORIGIN is the configured origin, never derived from the Host header.
export const middleware: Route.MiddlewareFunction[] = [
  async ({ request, context }, next) => {
    if (request.method !== "GET" && request.method !== "HEAD") {
      const appOrigin = process.env.APP_ORIGIN ?? `http://localhost:${process.env.PORT}`;
      const origin = request.headers.get("Origin");
      const site = request.headers.get("Sec-Fetch-Site");
      if ((origin !== null && origin !== appOrigin) || site === "cross-site" || site === "same-site") {
        throw new Response("Forbidden: cross-site request", { status: 403 });
      }
    }
    const res = await next();
    // Alternative single place for "database unavailable" (covers document AND .data requests).
    if (process.env.DBDOWN_IN_MIDDLEWARE === "1" && context.get(dbDownContext)) {
      return new Response("Database not available. Please try again later.", { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } });
    }
    return res;
  },
];

export function Layout({ children }: { children: React.ReactNode }) {
  const { nonce, noScripts } = useRenderContext();
  // build-time switch (same value in server and client bundles): see entry.client.tsx
  const noScroll = import.meta.env.VITE_PATCH_HISTORY === "1";
  useEffect(() => { document.documentElement.dataset.hydrated = "true"; }, []);
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <Meta />
        <Links nonce={import.meta.env.VITE_PLAIN_LINKS === "1" ? undefined : nonce} />
      </head>
      <body>
        <header><nav><ul><li><a href="/">Seminars</a></li><li><a href="/login">Sign in</a></li></ul></nav></header>
        <main>{children}</main>
        <footer><small>spike</small></footer>
        {noScripts ? null : (
          <>
            {noScroll ? null : <ScrollRestoration nonce={nonce} />}
            <Scripts nonce={nonce} />
          </>
        )}
      </body>
    </html>
  );
}

export default function App() {
  return <Outlet />;
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  if (isRouteErrorResponse(error)) {
    return <><h1>{error.status} {error.statusText}</h1><p>{String(error.data)}</p></>;
  }
  return <><h1>Something went wrong</h1><p>An unexpected error occurred.</p></>;
}
