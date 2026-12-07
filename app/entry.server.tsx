import { PassThrough } from "node:stream";
import type { EntryContext, HandleErrorFunction, RouterContextProvider } from "react-router";
import { ServerRouter } from "react-router";
import { createReadableStreamFromReadable } from "@react-router/node";
import { renderToPipeableStream } from "react-dom/server";
import { NonceContext } from "./nonce";
import { databaseFailureContext, nonceContext } from "./context";
import { isDatabaseUnreachable } from "../server/http/errors.server";

export const streamTimeout = 5_000;

export default function handleRequest(
  request: Request,
  responseStatusCode: number,
  responseHeaders: Headers,
  routerContext: EntryContext,
  loadContext: RouterContextProvider,
) {
  const nonce = loadContext.get(nonceContext);
  return new Promise<Response>((resolve, reject) => {
    const timeout = setTimeout(() => abort(), streamTimeout + 1000);
    // The whole document is rendered before it is sent (onAllReady), so a page is never sent in parts.
    const { pipe, abort } = renderToPipeableStream(
      <NonceContext.Provider value={nonce}>
        <ServerRouter context={routerContext} url={request.url} nonce={nonce} />
      </NonceContext.Provider>,
      {
        nonce,
        onAllReady() {
          clearTimeout(timeout);
          const body = new PassThrough();
          responseHeaders.set("Content-Type", "text/html; charset=utf-8");
          pipe(body);
          resolve(new Response(createReadableStreamFromReadable(body), { headers: responseHeaders, status: responseStatusCode }));
        },
        onShellError(error: unknown) {
          clearTimeout(timeout);
          reject(error);
        },
        onError(error: unknown) {
          responseStatusCode = 500;
          console.error(error);
        },
      },
    );
  });
}

/**
 * React Router's error hook, called with every error a loader, an action or the render raised. A database that cannot
 * be reached marks the request, so the root middleware answers with the database sentence (A21); anything else is
 * logged, and the error boundary draws the failure page (A22).
 */
export const handleError: HandleErrorFunction = (error, { request, context }) => {
  if (isDatabaseUnreachable(error)) {
    context.set(databaseFailureContext, { error });
    return;
  }
  if (!request.signal.aborted) console.error(error);
};

// The Express host uses these key objects (see app/context.ts).
export { sessionContext, nonceContext, clientAddressContext, redirectLocationContext } from "./context";
