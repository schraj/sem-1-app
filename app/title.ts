import type { RootData } from "./root";

/** A page's title as legacy writes it: `<page> - <site name>`; every page, the not-found and the failure page use it. */
export function titleText(page: string, siteName: string): string {
  return `${page} - ${siteName}`;
}

/** A route's title (its `meta`), with the site name from the root's data. */
export function pageTitle(page: string, matches: ReadonlyArray<{ id: string; loaderData?: unknown } | undefined>) {
  const root = matches.find((m) => m?.id === "root")?.loaderData as RootData | undefined;
  return [{ title: titleText(page, root?.siteName ?? "") }];
}
