import type { Config } from "@react-router/dev/config";

export default {
  ssr: true,
  buildDirectory: process.env.BUILD_DIR ?? "build",
  // "lazy" (the default) makes <Link> fetch /__manifest?p=... after hydration.
  // ROUTE_DISCOVERY=lazy at build time reproduces that.
  routeDiscovery: { mode: process.env.ROUTE_DISCOVERY === "lazy" ? "lazy" : "initial" },
} satisfies Config;
