import type { Config } from "@react-router/dev/config";

export default {
  ssr: true,
  // "initial": the browser gets the whole route manifest with the page and never asks for more (A31).
  routeDiscovery: { mode: "initial" },
} satisfies Config;
