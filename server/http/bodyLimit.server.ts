// A request body is never read without a bound. Pages read the form from the request stream themselves (Express parses
// no body), so the bound is checked here, before the session and before React Router: a body declared larger than
// the limit, or sent without a declared length, is refused unread. Legacy (PHP) drops a body over its post_max_size,
// 8 MB by default; the limit is the same, far above any form a person can fill in.
import type { RequestHandler } from "express";

export const MAX_BODY_BYTES = 8 * 1024 * 1024;

export function bodyLimit(max = MAX_BODY_BYTES): RequestHandler {
  return (req, res, next) => {
    const declared = req.get("content-length");
    const chunked = req.get("transfer-encoding") !== undefined;
    if (chunked && declared === undefined) {
      res.status(411).set("Connection", "close").type("text/plain").send("Length Required\n");
      return;
    }
    if (declared !== undefined && Number(declared) > max) {
      res.status(413).set("Connection", "close").type("text/plain").send("Payload Too Large\n");
      return;
    }
    next();
  };
}
