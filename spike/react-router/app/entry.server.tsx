import { PassThrough } from "node:stream";
import type { AppLoadContext, EntryContext } from "react-router";
import { createReadableStreamFromReadable } from "@react-router/node";
import { ServerRouter } from "react-router";
import { renderToPipeableStream } from "react-dom/server";
import { RenderContext } from "./nonce";

export const streamTimeout = 5_000;

export default function handleRequest(
  request: Request,
  responseStatusCode: number,
  responseHeaders: Headers,
  routerContext: EntryContext,
  loadContext: AppLoadContext,
) {
  if (request.method.toUpperCase() === "HEAD") {
    return new Response(null, { status: responseStatusCode, headers: responseHeaders });
  }
  const nonce = loadContext.cspNonce;
  return new Promise((resolve, reject) => {
    let timeoutId: ReturnType<typeof setTimeout> | undefined = setTimeout(() => abort(), streamTimeout + 1000);
    const { pipe, abort } = renderToPipeableStream(
      <RenderContext.Provider value={{ nonce, noScripts: loadContext.noScripts }}>
        <ServerRouter context={routerContext} url={request.url} nonce={nonce} />
      </RenderContext.Provider>,
      {
        nonce,
        // whole document at once, like a classic server-rendered page
        onAllReady() {
          const body = new PassThrough({
            final(cb) { clearTimeout(timeoutId); timeoutId = undefined; cb(); },
          });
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
