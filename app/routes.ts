import { type RouteConfig, index, route } from "@react-router/dev/routes";

// The addresses (DR-11, design section 6.1).
export default [
  index("routes/list.tsx"),
  route("sign-in", "routes/sign-in.tsx"),
  route("sign-out", "routes/sign-out.tsx"),
  route("seminars", "routes/seminars.tsx"),
  route("seminars/:number", "routes/seminar.tsx"),
  route("bookings", "routes/bookings.tsx"),
  route("cancel", "routes/cancel.tsx"),
] satisfies RouteConfig;
