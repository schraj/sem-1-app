// A redirect whose Location is sent exactly as given. React Router resolves a relative or empty Location against the
// route that answered (an empty destination would become "/sign-in"); legacy sends the destination after sign-in as
// it is, so that an empty one is an empty Location and "Array" is relative (A7, S-01.01.11). A page asks for this
// through the load context; the value is put in place just before the headers are written.
import type { RequestHandler } from "express";
import onHeaders from "on-headers";

export interface RedirectLocation {
  /** Makes this response's redirect carry exactly this Location. */
  keep(location: string): void;
}

export function redirectLocation(): RequestHandler {
  return (_req, res, next) => {
    let kept: string | undefined;
    res.locals.redirectLocation = { keep: (location: string) => void (kept = location) } satisfies RedirectLocation;
    onHeaders(res, () => {
      if (kept !== undefined && res.statusCode >= 300 && res.statusCode < 400) res.setHeader("Location", kept);
    });
    next();
  };
}
