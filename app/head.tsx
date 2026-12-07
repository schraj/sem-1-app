import pico from "@picocss/pico/css/pico.classless.min.css?url";

/**
 * What every document's head carries, listed once for the pages' layout (root.tsx) and for the failure page drawn
 * without the router (failurePage.tsx): the character set and viewport, the one stylesheet and the one site icon (A30),
 * both from this origin; the icon is also the browser's default address.
 */
export const HEAD_LINKS = [
  { rel: "stylesheet", href: pico },
  { rel: "icon", href: "/favicon.ico", type: "image/x-icon" },
];

export function HeadMeta() {
  return (
    <>
      <meta charSet="utf-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1" />
    </>
  );
}
