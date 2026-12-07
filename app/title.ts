import type { RootData } from "./root";

/** A page title as legacy writes it: `<page> - <site name>`. */
export function pageTitle(page: string, matches: ReadonlyArray<{ id: string; loaderData?: unknown } | undefined>) {
  const root = matches.find((m) => m?.id === "root")?.loaderData as RootData | undefined;
  return [{ title: `${page} - ${root?.siteName ?? ""}` }];
}
