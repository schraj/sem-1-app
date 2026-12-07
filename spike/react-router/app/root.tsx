import { useEffect } from "react";
import { isRouteErrorResponse, Links, Meta, Scripts, ScrollRestoration, type LinksFunction } from "react-router";
import { Outlet } from "react-router";
import pico from "@picocss/pico/css/pico.classless.min.css?url";
import { useRenderContext } from "./nonce";
import type { Route } from "./+types/root";

export const links: LinksFunction = () => [{ rel: "stylesheet", href: pico }];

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
        <Links nonce={nonce} />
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
