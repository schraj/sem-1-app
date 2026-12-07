import { type RouteConfig, route } from "@react-router/dev/routes";

// The addresses (DR-11, design section 6.1).
export default [route("sign-in", "routes/sign-in.tsx")] satisfies RouteConfig;
