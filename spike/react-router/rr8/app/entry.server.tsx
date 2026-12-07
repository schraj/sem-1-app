import { PassThrough } from "node:stream";
import type { EntryContext, HandleErrorFunction, RouterContextProvider } from "react-router";
import { createReadableStreamFromReadable } from "@react-router/node";
import { ServerRouter } from "react-router";
import { renderToPipeableStream } from "react-dom/server";
import { RenderContext } from "./nonce";
import { dbDownContext, renderContext } from "./context";
import { DatabaseUnavailableError } from "./domain/errors";

export const streamTimeout = 5_000;

const DB_DOWN_TEXT = "Database not available. Please try again later.";

// Called with the ORIGINAL error (before production sanitizing) and the same context provider
// that handleRequest receives.
export const handleError: HandleErrorFunction = (error, { context, request }) => {
  if (error instanceof DatabaseUnavailableError) { context.set(dbDownContext, true); return; }
  if (!request.signal.aborted) console.error(error);
};

export default function handleRequest(
  request: Request,
  responseStatusCode: number,
  responseHeaders: Headers,
  routerContext: EntryContext,
  loadContext: RouterContextProvider,
) {
  // Experiment: what does routerContext carry about the error?
  const errors = routerContext.staticHandlerContext.errors;
  if (process.env.LOG_ERRORS === "1" && errors) {
    for (const [route, e] of Object.entries(errors)) {
      console.log(`[errors] ${request.method} ${route}: ${(e as Error)?.constructor?.name} "${(e as Error)?.message}" instanceof DatabaseUnavailableError=${e instanceof DatabaseUnavailableError}`);
    }
  }
  if (loadContext.get(dbDownContext)) {
    return new Response(DB_DOWN_TEXT, { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } });
  }
  if (request.method.toUpperCase() === "HEAD") {
    return new Response(null, { status: responseStatusCode, headers: responseHeaders });
  }
  const { cspNonce: nonce, noScripts } = loadContext.get(renderContext);
  return new Promise((resolve, reject) => {
    let timeoutId: ReturnType<typeof setTimeout> | undefined = setTimeout(() => abort(), streamTimeout + 1000);
    const { pipe, abort } = renderToPipeableStream(
      <RenderContext.Provider value={{ nonce, noScripts }}>
        <ServerRouter context={routerContext} url={request.url} nonce={nonce} />
      </RenderContext.Provider>,
      {
        nonce,
        onAllReady() {
          const body = new PassThrough({ final(cb) { clearTimeout(timeoutId); timeoutId = undefined; cb(); } });
          responseHeaders.set("Content-Type", "text/html; charset=utf-8");
          pipe(body);
          resolve(new Response(createReadableStreamFromReadable(body), { headers: responseHeaders, status: responseStatusCode }));
        },
        onShellError(error: unknown) { reject(error); },
        onError(error: unknown) { responseStatusCode = 500; console.error(error); },
      },
    );
  });
}

// Re-exported so the Express host uses the same context key objects as the bundled app.
export { sessionContext, dbContext, renderContext } from "./context";
