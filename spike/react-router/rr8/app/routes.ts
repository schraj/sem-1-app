import { type RouteConfig, index, route } from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),
  route("login", "routes/login.tsx"),
  route("logout", "routes/logout.tsx"),
  route("book/:id", "routes/book.tsx"),
  route("boom", "routes/boom.tsx"),
  route("dberror", "routes/dberror.tsx"),
  route("dberror-resource", "routes/dberror-resource.tsx"),
  route("thrown-response", "routes/thrown-response.tsx"),
  route("mismatch", "routes/mismatch.tsx"),
  route("dbdown", "routes/dbdown.tsx"),
] satisfies RouteConfig;
